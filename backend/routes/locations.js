import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess } from '../middleware/auth.js';

const router = express.Router();

// Get full shop structure: Sections with their locations and occupancy
router.get('/', authenticateToken, requireShopAccess('locations:view'), (req, res) => {
  try {
    const shopId = req.shop.id;

    const sections = db.prepare(`
      SELECT * FROM sections 
      WHERE shop_id = ? AND is_active = 1 
      ORDER BY name ASC
    `).all(shopId);

    const locations = db.prepare(`
      SELECT l.*, s.name as section_name,
        COALESCE(SUM(i.quantity), 0) as current_occupancy,
        COUNT(DISTINCT i.product_id) as stored_product_types
      FROM locations l
      LEFT JOIN sections s ON l.section_id = s.id
      LEFT JOIN inventory_levels i ON l.id = i.location_id AND i.quantity > 0
      WHERE l.shop_id = ? AND l.is_active = 1
      GROUP BY l.id
      ORDER BY l.code ASC
    `).all(shopId);

    // Group locations by section
    const structuredSections = sections.map(sec => ({
      ...sec,
      locations: locations.filter(loc => loc.section_id === sec.id)
    }));

    // Locations without section
    const unassignedLocations = locations.filter(loc => !loc.section_id);

    res.json({
      sections: structuredSections,
      unassignedLocations,
      allLocations: locations
    });
  } catch (err) {
    console.error('Get locations error:', err);
    res.status(500).json({ error: 'Failed to fetch shop physical layout' });
  }
});

// Add Section
router.post('/sections', authenticateToken, requireShopAccess('locations:add'), (req, res) => {
  try {
    const { name, description } = req.body;
    const shopId = req.shop.id;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Section name is required' });
    }

    const result = db.prepare(`
      INSERT INTO sections (shop_id, name, description)
      VALUES (?, ?, ?)
    `).run(shopId, name.trim(), description || '');

    const section = db.prepare('SELECT * FROM sections WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ message: 'Section created successfully', section });
  } catch (err) {
    console.error('Add section error:', err);
    res.status(500).json({ error: 'Failed to add section' });
  }
});

// Update Section
router.put('/sections/:id', authenticateToken, requireShopAccess('locations:edit'), (req, res) => {
  try {
    const { name, description } = req.body;
    const sectionId = req.params.id;
    const shopId = req.shop.id;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Section name is required' });
    }

    const result = db.prepare(`
      UPDATE sections SET name = ?, description = ? WHERE id = ? AND shop_id = ?
    `).run(name.trim(), description || '', sectionId, shopId);

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Section not found' });
    }

    const updated = db.prepare('SELECT * FROM sections WHERE id = ?').get(sectionId);
    res.json({ message: 'Section updated successfully', section: updated });
  } catch (err) {
    console.error('Update section error:', err);
    res.status(500).json({ error: 'Failed to update section' });
  }
});

// Add Location (Rack, Shelf, Bin, Pallet, etc.)
router.post('/', authenticateToken, requireShopAccess('locations:add'), (req, res) => {
  try {
    const { sectionId, name, code, type, capacity = 100, capacityUnit = 'Units', parentLocationId } = req.body;
    const shopId = req.shop.id;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Location name is required' });
    }

    // Auto-generate code if not provided
    const locCode = code ? code.trim().toUpperCase() : `LOC-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

    // Check duplicate code in this shop
    const existing = db.prepare('SELECT id FROM locations WHERE shop_id = ? AND code = ? AND is_active = 1').get(shopId, locCode);
    if (existing) {
      return res.status(400).json({ error: `Location code '${locCode}' already exists in this shop` });
    }

    const result = db.prepare(`
      INSERT INTO locations (shop_id, section_id, parent_location_id, name, code, type, capacity, capacity_unit)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      shopId,
      sectionId || null,
      parentLocationId || null,
      name.trim(),
      locCode,
      type || 'Shelf',
      Number(capacity) || 100,
      capacityUnit || 'Units'
    );

    const location = db.prepare('SELECT * FROM locations WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ message: 'Location created successfully', location });
  } catch (err) {
    console.error('Add location error:', err);
    res.status(500).json({ error: 'Failed to create location' });
  }
});

// Delete a section. Locations inside it are preserved and become unassigned,
// so no stock, shelf or history data is ever lost.
router.delete('/sections/:id', authenticateToken, requireShopAccess('locations:full'), (req, res) => {
  try {
    const sectionId = req.params.id;
    const shopId = req.shop.id;

    const section = db.prepare('SELECT * FROM sections WHERE id = ? AND shop_id = ?').get(sectionId, shopId);
    if (!section) {
      return res.status(404).json({ error: 'Section not found' });
    }

    const locationCount = db.prepare(
      'SELECT COUNT(*) AS c FROM locations WHERE section_id = ? AND is_active = 1'
    ).get(sectionId).c;

    const transaction = db.transaction(() => {
      db.prepare('UPDATE locations SET section_id = NULL WHERE section_id = ? AND shop_id = ?').run(sectionId, shopId);
      db.prepare('DELETE FROM sections WHERE id = ? AND shop_id = ?').run(sectionId, shopId);
    });
    transaction();

    res.json({
      message: `Section "${section.name}" deleted. ${locationCount} location(s) were kept and are now unassigned.`,
      unassignedLocations: locationCount
    });
  } catch (err) {
    console.error('Delete section error:', err);
    res.status(500).json({ error: 'Failed to delete section' });
  }
});

// Update Location
router.put('/:id', authenticateToken, requireShopAccess('locations:edit'), (req, res) => {
  try {
    const { sectionId, name, code, type, capacity, capacityUnit } = req.body;
    const locationId = req.params.id;
    const shopId = req.shop.id;

    const current = db.prepare('SELECT * FROM locations WHERE id = ? AND shop_id = ?').get(locationId, shopId);
    if (!current) {
      return res.status(404).json({ error: 'Location not found' });
    }

    db.prepare(`
      UPDATE locations 
      SET section_id = COALESCE(?, section_id),
          name = COALESCE(?, name),
          code = COALESCE(?, code),
          type = COALESCE(?, type),
          capacity = COALESCE(?, capacity),
          capacity_unit = COALESCE(?, capacity_unit)
      WHERE id = ? AND shop_id = ?
    `).run(
      sectionId !== undefined ? sectionId : current.section_id,
      name ? name.trim() : current.name,
      code ? code.trim().toUpperCase() : current.code,
      type || current.type,
      capacity !== undefined ? Number(capacity) : current.capacity,
      capacityUnit || current.capacity_unit,
      locationId,
      shopId
    );

    const updated = db.prepare('SELECT * FROM locations WHERE id = ?').get(locationId);
    res.json({ message: 'Location updated successfully', location: updated });
  } catch (err) {
    console.error('Update location error:', err);
    res.status(500).json({ error: 'Failed to update location' });
  }
});

// Deactivate Location
router.delete('/:id', authenticateToken, requireShopAccess('locations:full'), (req, res) => {
  try {
    const locationId = req.params.id;
    const shopId = req.shop.id;

    // Check if items are currently stored
    const stockCount = db.prepare(`
      SELECT SUM(quantity) as total_qty FROM inventory_levels 
      WHERE location_id = ? AND quantity > 0
    `).get(locationId);

    if (stockCount && stockCount.total_qty > 0) {
      return res.status(400).json({ 
        error: `Cannot delete location: It currently holds ${stockCount.total_qty} units of stock. Please transfer stock first.` 
      });
    }

    db.prepare('UPDATE locations SET is_active = 0 WHERE id = ? AND shop_id = ?').run(locationId, shopId);
    res.json({ message: 'Location deactivated successfully' });
  } catch (err) {
    console.error('Delete location error:', err);
    res.status(500).json({ error: 'Failed to deactivate location' });
  }
});

// Step 8B: Location QR details - Products and quantities stored at this location
router.get('/:id/occupancy', authenticateToken, requireShopAccess('locations:view'), (req, res) => {
  try {
    const locationId = req.params.id;
    const shopId = req.shop.id;

    const location = db.prepare(`
      SELECT l.*, s.name as section_name
      FROM locations l
      LEFT JOIN sections s ON l.section_id = s.id
      WHERE l.id = ? AND l.shop_id = ?
    `).get(locationId, shopId);

    if (!location) {
      return res.status(404).json({ error: 'Location not found' });
    }

    const items = db.prepare(`
      SELECT i.quantity, p.id as product_id, p.name as product_name, p.product_code, p.sku, p.selling_price, c.name as category_name
      FROM inventory_levels i
      JOIN products p ON i.product_id = p.id
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE i.location_id = ? AND i.quantity > 0
      ORDER BY p.name ASC
    `).all(locationId);

    const totalOccupied = items.reduce((sum, item) => sum + item.quantity, 0);
    const occupancyPercentage = location.capacity > 0 ? Math.min(100, Math.round((totalOccupied / location.capacity) * 100)) : 0;

    res.json({
      location,
      items,
      totalOccupied,
      occupancyPercentage
    });
  } catch (err) {
    console.error('Location occupancy error:', err);
    res.status(500).json({ error: 'Failed to fetch location details' });
  }
});

export default router;

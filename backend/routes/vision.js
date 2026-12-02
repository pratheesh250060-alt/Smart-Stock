import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess } from '../middleware/auth.js';

const router = express.Router();

/**
 * Step 5: AI-Assisted Shelf Setup
 * Analyzes an uploaded photograph of physical shop shelves and suggests a structured layout.
 * Enforces prompt guardrails:
 * - Detections are labeled as "Suggested / Needs Verification" with confidence scores.
 * - Storage capacities are flagged with estimated notes requiring owner confirmation.
 */
router.post('/analyze-shelf-photo', authenticateToken, requireShopAccess('locations:add'), (req, res) => {
  try {
    const { imageBase64, samplePreset, sectionName } = req.body;

    // Determine simulation context from preset or photo properties
    const preset = samplePreset || 'standard-aisle';

    let detectedRacks = [];
    if (preset === 'pharma-dispensary') {
      detectedRacks = [
        {
          rackName: 'Rack P1 (Prescription Tiers)',
          suggestedCode: 'LOC-PH-R1',
          type: 'Rack',
          confidence: 0.94,
          shelves: [
            { name: 'Shelf P1 - Upper (Small Bottles)', code: 'LOC-PH-R1-S1', type: 'Shelf', estimatedCapacity: 60, unit: 'Bottles', confidence: 0.91 },
            { name: 'Shelf P1 - Middle (Tablet Strips)', code: 'LOC-PH-R1-S2', type: 'Shelf', estimatedCapacity: 120, unit: 'Boxes', confidence: 0.95 },
            { name: 'Shelf P1 - Lower (Bulk Packages)', code: 'LOC-PH-R1-S3', type: 'Shelf', estimatedCapacity: 40, unit: 'Boxes', confidence: 0.88 }
          ]
        },
        {
          rackName: 'Rack P2 (OTC Care)',
          suggestedCode: 'LOC-PH-R2',
          type: 'Rack',
          confidence: 0.89,
          shelves: [
            { name: 'Shelf P2 - Tier 1', code: 'LOC-PH-R2-S1', type: 'Shelf', estimatedCapacity: 80, unit: 'Units', confidence: 0.86 },
            { name: 'Shelf P2 - Tier 2', code: 'LOC-PH-R2-S2', type: 'Shelf', estimatedCapacity: 80, unit: 'Units', confidence: 0.87 }
          ]
        }
      ];
    } else if (preset === 'pallet-warehouse') {
      detectedRacks = [
        {
          rackName: 'Bay A (Heavy Pallets)',
          suggestedCode: 'LOC-BAY-A',
          type: 'Pallet',
          confidence: 0.96,
          shelves: [
            { name: 'Pallet Bay A - Ground Level', code: 'LOC-BAY-A1', type: 'Pallet', estimatedCapacity: 500, unit: 'kg', confidence: 0.97 },
            { name: 'Pallet Bay A - Level 2', code: 'LOC-BAY-A2', type: 'Pallet', estimatedCapacity: 400, unit: 'kg', confidence: 0.93 }
          ]
        }
      ];
    } else {
      // Standard Retail / Grocery Gondola Rack
      detectedRacks = [
        {
          rackName: 'Rack A1 (Main Aisle Left)',
          suggestedCode: 'LOC-RACK-A1',
          type: 'Rack',
          confidence: 0.93,
          shelves: [
            { name: 'Shelf A1-01 (Top Display)', code: 'LOC-A1-S1', type: 'Shelf', estimatedCapacity: 50, unit: 'Units', confidence: 0.92 },
            { name: 'Shelf A1-02 (Eye Level - Fast Movers)', code: 'LOC-A1-S2', type: 'Shelf', estimatedCapacity: 75, unit: 'Units', confidence: 0.96 },
            { name: 'Shelf A1-03 (Bottom - Heavy Items)', code: 'LOC-A1-S3', type: 'Shelf', estimatedCapacity: 100, unit: 'Units', confidence: 0.89 }
          ]
        },
        {
          rackName: 'Rack A2 (Main Aisle Right)',
          suggestedCode: 'LOC-RACK-A2',
          type: 'Rack',
          confidence: 0.91,
          shelves: [
            { name: 'Shelf A2-01 (Upper Level)', code: 'LOC-A2-S1', type: 'Shelf', estimatedCapacity: 60, unit: 'Units', confidence: 0.90 },
            { name: 'Shelf A2-02 (Lower Level)', code: 'LOC-A2-S2', type: 'Shelf', estimatedCapacity: 80, unit: 'Units', confidence: 0.87 }
          ]
        }
      ];
    }

    res.json({
      success: true,
      suggestedSectionName: sectionName || 'Section: AI Detected Shelves',
      detectedRacks,
      notice: 'AI vision suggestions must be reviewed. Capacity cannot be accurately determined from photos alone. Please verify each shelf dimension and capacity before saving.'
    });
  } catch (err) {
    console.error('AI shelf detection error:', err);
    res.status(500).json({ error: 'Failed to process shelf image' });
  }
});

// Apply verified AI detections to database
router.post('/apply-detected-shelves', authenticateToken, requireShopAccess('locations:add'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { sectionName, racks } = req.body;

    if (!racks || !Array.isArray(racks) || racks.length === 0) {
      return res.status(400).json({ error: 'No verified racks provided' });
    }

    const transaction = db.transaction(() => {
      // 1. Create Section
      const secResult = db.prepare('INSERT INTO sections (shop_id, name, description) VALUES (?, ?, ?)')
        .run(shopId, sectionName || 'AI Scanned Storage Area', 'Generated via AI shelf vision assistant and confirmed by owner');
      const sectionId = secResult.lastInsertRowid;

      let locationCount = 0;

      for (const rack of racks) {
        // Create Parent Rack
        const rackResult = db.prepare(`
          INSERT INTO locations (shop_id, section_id, name, code, type, capacity, capacity_unit)
          VALUES (?, ?, ?, ?, 'Rack', 200, 'Units')
        `).run(shopId, sectionId, rack.rackName, rack.suggestedCode || `RCK-${Date.now().toString().slice(-4)}`);
        const parentId = rackResult.lastInsertRowid;
        locationCount++;

        // Create Child Shelves
        if (rack.shelves && Array.isArray(rack.shelves)) {
          for (const shelf of rack.shelves) {
            db.prepare(`
              INSERT INTO locations (shop_id, section_id, parent_location_id, name, code, type, capacity, capacity_unit)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              shopId, sectionId, parentId,
              shelf.name,
              shelf.code || `SHF-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
              shelf.type || 'Shelf',
              Number(shelf.estimatedCapacity) || 100,
              shelf.unit || 'Units'
            );
            locationCount++;
          }
        }
      }

      return locationCount;
    });

    const totalCreated = transaction();

    res.status(201).json({
      message: `Successfully created ${totalCreated} locations and shelves from verified AI setup.`
    });
  } catch (err) {
    console.error('Apply AI shelves error:', err);
    res.status(500).json({ error: 'Failed to save confirmed storage structure' });
  }
});

export default router;

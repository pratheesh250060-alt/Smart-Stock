import db, { initDatabase } from '../db.js';
initDatabase();
console.log('tables:', db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name).join(', '));
console.log('branches:', db.prepare('SELECT * FROM branches').all());
console.log('product cols:', db.prepare('PRAGMA table_info(products)').all().map(c => c.name).join(', '));
console.log('product count:', db.prepare('SELECT COUNT(*) c FROM products').get().c);

const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const migrate = async () => {
  try {
    console.log('Starting migration to add "major" column...');
    
    // Add major column if it doesn't exist without dropping the table
    await pool.query(`
      DO $$ 
      BEGIN 
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='users' AND column_name='major') THEN
          ALTER TABLE users ADD COLUMN major VARCHAR(100);
        END IF;
      END $$;
    `);

    console.log('Migration successful: "major" column added (if missing). Data is safe.');

    console.log('Starting migration to create "marketplace_items" table...');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS marketplace_items (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        price DECIMAL(10, 2) NOT NULL,
        category VARCHAR(100) NOT NULL,
        condition VARCHAR(50) NOT NULL,
        description TEXT,
        image_url TEXT,
        seller_name VARCHAR(255),
        seller_dept VARCHAR(255),
        location VARCHAR(255),
        contact_info VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    
    // Add location and contact_info if they don't exist
    await pool.query(`
      DO $$ 
      BEGIN 
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='marketplace_items' AND column_name='location') THEN
          ALTER TABLE marketplace_items ADD COLUMN location VARCHAR(255);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='marketplace_items' AND column_name='contact_info') THEN
          ALTER TABLE marketplace_items ADD COLUMN contact_info VARCHAR(100);
        END IF;
      END $$;
    `);

    console.log('Creating "lost_found_items" table...');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS lost_found_items (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        category VARCHAR(100) NOT NULL,
        status VARCHAR(50) NOT NULL, -- Lost or Found
        location VARCHAR(255) NOT NULL,
        date TIMESTAMP NOT NULL,
        description TEXT,
        image_url TEXT,
        contact_info VARCHAR(100),
        reporter_name VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    console.log('Migration successful: All tables ensured.');

    process.exit(0);
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  }
};

migrate();

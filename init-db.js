const { Pool } = require('pg');
require('dotenv').config();
const bcrypt = require('bcryptjs');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const initDb = async () => {
  try {
    // Create Users table WITHOUT dropping it, just using IF NOT EXISTS
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        full_name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        role VARCHAR(50) NOT NULL CHECK (role IN ('student', 'advisor')),
        department VARCHAR(100) NOT NULL,
        major VARCHAR(100),
        status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
        phone VARCHAR(20),
        office VARCHAR(255),
        bio TEXT,
        office_hours JSONB DEFAULT '[]',
        specialization VARCHAR(255),
        university VARCHAR(255),
        notification_settings JSONB DEFAULT '{"email": true, "push": true, "newStudentApproval": true, "studentMessages": true, "courseReviews": false, "weeklyDigest": true, "systemUpdates": false}',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Table "users" ensured (not dropped).');

    // Seed Advisors
    const advisors = [
      {
        full_name: 'Dr. Elena Mitchell',
        email: 'is_advisor@university.edu',
        password: 'Advisor@1234',
        role: 'advisor',
        department: 'Information Systems',
        status: 'approved',
        phone: '+1 (555) 123-4567',
        office: 'Engineering Building, Room 305',
        bio: 'Experienced academic advisor specializing in Information Systems.'
      },
      {
        full_name: 'Dr. John Smith',
        email: 'cs_advisor@university.edu',
        password: 'Advisor@1234',
        role: 'advisor',
        department: 'Computer Science',
        status: 'approved',
        phone: '+1 (555) 987-6543',
        office: 'Engineering Building, Room 402',
        bio: 'Academic advisor with a focus on Computer Science and Artificial Intelligence.'
      }
    ];

    for (const adv of advisors) {
      const hashedPassword = await bcrypt.hash(adv.password, 10);
      await pool.query(
        'INSERT INTO users (full_name, email, password, role, department, status, phone, office, bio) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (email) DO NOTHING',
        [adv.full_name, adv.email, hashedPassword, adv.role, adv.department, adv.status, adv.phone, adv.office, adv.bio]
      );
    }
    console.log('Advisors seeded successfully.');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS schedules (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        day VARCHAR(50) NOT NULL,
        start_time TIME NOT NULL,
        end_time TIME NOT NULL,
        type VARCHAR(50) NOT NULL CHECK (type IN ('class', 'meeting', 'office-hours')),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Table "schedules" ensured.');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        type VARCHAR(50) NOT NULL,
        title VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        priority VARCHAR(20) DEFAULT 'regular',
        is_read BOOLEAN DEFAULT false,
        related_id INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Table "notifications" ensured.');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS resources (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        course_id INTEGER,
        title VARCHAR(255) NOT NULL,
        type VARCHAR(50) CHECK (type IN ('Note', 'Past Paper', 'Link', 'Video', 'Other')),
        content_url TEXT,
        description TEXT,
        category VARCHAR(100) DEFAULT 'General',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Table "resources" ensured.');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS ai_study_plans (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        plan_data JSONB NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Table "ai_study_plans" ensured.');
    
    process.exit(0);
  } catch (err) {
    console.error('Error initializing database:', err);
    process.exit(1);
  }
};

initDb();

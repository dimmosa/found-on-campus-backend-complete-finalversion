const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && (process.env.DATABASE_URL.includes('supabase') || process.env.NODE_ENV === 'production')
    ? { rejectUnauthorized: false }
    : false
});

pool.query('SELECT NOW()')
  .then(() => {
    console.log('Database connection verified successfully.');
  })
  .catch((err) => {
    console.error('Database connection verification failed:', err.message);
  });

pool.on('error', (err) => {
  console.error('Unexpected error on idle client', err);
  process.exit(-1);
});

module.exports = {
  query: (text, params) => pool.query(text, params),
  pool
};

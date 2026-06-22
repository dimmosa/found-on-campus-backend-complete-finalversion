const { pool } = require('./src/config/db');
(async () => {
  try {
    const { rows } = await pool.query('SELECT id, title, type, file_url FROM course_content ORDER BY id DESC LIMIT 5');
    console.log('Last 5 course contents:', JSON.stringify(rows, null, 2));
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
})();

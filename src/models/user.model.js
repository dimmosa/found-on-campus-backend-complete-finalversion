const db = require('../config/db');

const User = {
  findByEmail: async (email) => {
    const result = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    return result.rows[0];
  },

  findAllStudents: async () => {
    const result = await db.query('SELECT id FROM users WHERE role = \'student\'');
    return result.rows;
  },

  create: async (userData) => {
    const { fullName, email, password, role, department, status } = userData;
    const result = await db.query(
      'INSERT INTO users (full_name, email, password, role, department, status) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, full_name, email, role, department, status',
      [fullName, email, password, role, department, status]
    );
    return result.rows[0];
  },

  findById: async (id) => {
    const result = await db.query('SELECT id, full_name, email, role, department, major, status, phone, office, bio, office_hours, notification_settings, specialization, university FROM users WHERE id = $1', [id]);
    return result.rows[0];
  },

  findStudentsByDepartment: async (department) => {
    const result = await db.query(
      'SELECT id, full_name, email, role, department, major, status, created_at FROM users WHERE role = \'student\' AND department = $1 ORDER BY created_at DESC',
      [department]
    );
    return result.rows;
  },

  findAdvisorByDepartment: async (department) => {
    const result = await db.query(
      'SELECT id, full_name, email, role, department, status, phone, office, bio, office_hours FROM users WHERE role = \'advisor\' AND department = $1 LIMIT 1',
      [department]
    );
    return result.rows[0];
  },

  updateStatus: async (id, status) => {
    const result = await db.query(
      'UPDATE users SET status = $1 WHERE id = $2 RETURNING id, full_name, email, status',
      [status, id]
    );
    return result.rows[0];
  },

  delete: async (id) => {
    const result = await db.query('DELETE FROM users WHERE id = $1 RETURNING id', [id]);
    return result.rows[0];
  },

  updateProfile: async (id, profileData) => {
    const existingResult = await db.query(
      `SELECT full_name, phone, office, bio, office_hours, notification_settings, specialization, university, major, department
       FROM users WHERE id = $1`,
      [id]
    );
    const u = existingResult.rows[0];
    if (!u) return null;

    const has = (k) => Object.prototype.hasOwnProperty.call(profileData, k);

    const nonEmpty = (v) => v != null && String(v).trim() !== '';

    let fullName = has('fullName') ? profileData.fullName : u.full_name;
    if (!nonEmpty(fullName)) fullName = u.full_name;
    if (!nonEmpty(fullName)) {
      throw new Error('Full name is required');
    }

    const phone = has('phone') ? profileData.phone : u.phone;
    const office = has('office') ? profileData.office : u.office;
    const bio = has('bio') ? profileData.bio : u.bio;

    const officeHoursVal = has('officeHours')
      ? profileData.officeHours || []
      : u.office_hours || [];
    const officeHoursJson = JSON.stringify(officeHoursVal);

    const hasNotificationUpdate = has('notificationSettings');
    const notificationJson = hasNotificationUpdate ? JSON.stringify(profileData.notificationSettings || {}) : null;

    const specialization = has('specialization') ? profileData.specialization : u.specialization;
    const university = has('university') ? profileData.university : u.university;

    let major;
    let department;
    if (has('major') || has('department')) {
      const rawMajor = has('major') ? profileData.major : u.major;
      const rawDept = has('department') ? profileData.department : u.department;
      const nextMajor = nonEmpty(rawMajor) ? String(rawMajor).trim() : null;
      const nextDept = nonEmpty(rawDept) ? String(rawDept).trim() : null;
      major = nextMajor || nextDept || u.major || null;
      department = nextDept || nextMajor || u.department || null;
    } else {
      major = u.major;
      department = u.department;
    }
    if (!nonEmpty(department)) {
      department = u.department;
    }
    if (!nonEmpty(department)) {
      throw new Error('Department is required');
    }

    const result = await db.query(
      `UPDATE users 
       SET full_name = $1, phone = $2, office = $3, bio = $4, office_hours = $5::jsonb, 
           notification_settings = COALESCE($6::jsonb, notification_settings), specialization = $7, university = $8,
           major = $9, department = $10
       WHERE id = $11 
       RETURNING id, full_name, email, role, department, major, status, phone, office, bio, office_hours, notification_settings, specialization, university`,
      [
        fullName,
        phone ?? null,
        office ?? null,
        bio ?? null,
        officeHoursJson,
        notificationJson,
        specialization ?? null,
        university ?? null,
        major ?? null,
        department ?? null,
        id
      ]
    );
    return result.rows[0];
  }
};

module.exports = User;

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/user.model');

/** Digits only, 7–15 length; empty → null */
function normalizePhoneOrNull(phone) {
  if (phone == null || phone === '') return null;
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    throw new Error('Phone must contain 7 to 15 digits');
  }
  return digits;
}

const authService = {
  registerUser: async (userData) => {
    const { fullName, email, password, role, department } = userData;

    // Check if user exists
    const existingUser = await User.findByEmail(email);
    if (existingUser) {
      throw new Error('Email already registered');
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Default status
    const status = role === 'advisor' ? 'approved' : 'pending';

    const newUser = await User.create({
      fullName,
      email,
      password: hashedPassword,
      role,
      department,
      status
    });

    return {
      message: role === 'student' ? 'Registration successful! Awaiting advisor approval.' : 'Advisor account created successfully.',
      user: newUser
    };
  },

  loginUser: async (email, password) => {
    const user = await User.findByEmail(email);

    if (!user) {
      throw new Error('Invalid credentials');
    }

    // Check password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      throw new Error('Invalid credentials');
    }

    // Check status
    if (user.role === 'student' && user.status === 'pending') {
      const error = new Error('Account is still undergoing advisor verification.');
      error.status = 403;
      error.customCode = 'pending';
      throw error;
    }

    if (user.status === 'rejected') {
      const error = new Error('Your registration request was rejected by the department.');
      error.status = 403;
      error.customCode = 'rejected';
      throw error;
    }

    // Create Token
    const token = jwt.sign(
      { id: user.id, role: user.role, department: user.department },
      process.env.JWT_SECRET,
      { expiresIn: '2h' }
    );

    return {
      token,
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        role: user.role,
        department: user.department,
        status: user.status
      }
    };
  },

  getProfile: async (id) => {
    const user = await User.findById(id);
    if (!user) {
      throw new Error('User not found');
    }
    return user;
  },

  updateProfile: async (id, profileData) => {
    const payload = { ...profileData };
    if (Object.prototype.hasOwnProperty.call(profileData, 'phone')) {
      payload.phone = normalizePhoneOrNull(profileData.phone);
    }
    const updatedUser = await User.updateProfile(id, payload);
    if (!updatedUser) {
      throw new Error('Could not update profile');
    }
    return updatedUser;
  }
};

module.exports = authService;

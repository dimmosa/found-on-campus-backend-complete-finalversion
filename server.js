const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
require('dotenv').config();
const { startReminderService } = require('./src/services/notification.service');

// Polyfill for DOMMatrix and other browser globals needed by some PDF libraries in Node environment (Vercel fix)
if (typeof global.DOMMatrix === 'undefined') {
  global.DOMMatrix = class DOMMatrix {
    constructor() {
      this.m11 = 1; this.m12 = 0; this.m13 = 0; this.m14 = 0;
      this.m21 = 0; this.m22 = 1; this.m23 = 0; this.m24 = 0;
      this.m31 = 0; this.m32 = 0; this.m33 = 1; this.m34 = 0;
      this.m41 = 0; this.m42 = 0; this.m43 = 0; this.m44 = 1;
    }
  };
}

const app = express();
const port = process.env.PORT || 5001;

// Ensure uploads folder exists (local dev only — Vercel uses Cloudinary)
if (process.env.NODE_ENV !== 'production') {
  const uploadsDir = path.join(__dirname, 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir);
  }
  app.use('/uploads', express.static(uploadsDir));
}

// Middleware
app.use(cors());
app.use(express.json());

// Routes
const authRoutes = require('./src/routes/auth.routes');
const scheduleRoutes = require('./src/routes/schedule.routes');
const marketplaceRoutes = require('./src/routes/marketplace.routes');
const lostFoundRoutes = require('./src/routes/lostfound.routes');
const helpRoutes = require('./src/routes/help.routes');
const studentScheduleRoutes = require('./src/routes/student_schedule.routes');
const studentAssignmentRoutes = require('./src/routes/student_assignment.routes');
const studentCourseRoutes = require('./src/routes/student_course.routes');
const quizRoutes = require('./src/routes/quiz.routes');
const chatRoutes = require('./src/routes/chat.routes');
const advisorChatRoutes = require('./src/routes/advisorChat.routes');
const uploadRoutes = require('./src/routes/upload.routes');
const notificationRoutes = require('./src/routes/notification.routes');
const resourceRoutes = require('./src/routes/resource.routes');
const aiPlannerRoutes = require('./src/routes/aiPlanner.routes');
const dashboardRoutes = require('./src/routes/dashboard.routes');

app.use('/api/auth', authRoutes);
app.use('/api/schedule', scheduleRoutes);
app.use('/api/marketplace', marketplaceRoutes);
app.use('/api/lost-found', lostFoundRoutes);
app.use('/api/help', helpRoutes);
app.use('/api/student-schedule', studentScheduleRoutes);
app.use('/api/student-assignment', studentAssignmentRoutes);
app.use('/api/student-course', studentCourseRoutes);
app.use('/api/quizzes', quizRoutes);
app.use('/api/chats', chatRoutes);
app.use('/api/advisor-chat', advisorChatRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/resources', resourceRoutes);
app.use('/api/ai-planner', aiPlannerRoutes);
app.use('/api/dashboard', dashboardRoutes);



// Root route
app.get('/', (req, res) => {
  res.send('AcademicFlow API is running...');
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: 'Internal Server Error' });
});

const http = require('http');
const server = http.createServer(app);
const { Server } = require('socket.io');

const io = new Server(server, {
  cors: {
    origin: "*", // Adjust in production
    methods: ["GET", "POST"]
  }
});

// Socket.io logic
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  socket.on('join_room', (userId) => {
    socket.join(`user_${userId}`);
    console.log(`User ${userId} joined room user_${userId}`);
  });

  socket.on('disconnect', () => {
    console.log('User disconnected');
  });
});

// Make io accessible to routes
app.set('socketio', io);

// Start Background Services
startReminderService(app);

server.listen(port, () => {
  console.log(`Server running on port ${port}`);
});

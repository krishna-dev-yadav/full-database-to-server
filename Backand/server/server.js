import { config } from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import express from 'express';
import mongoose from 'mongoose';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env with absolute path and debug
const envPath = resolve(__dirname, '.env');
console.log('📁 Loading .env from:', envPath);

const result = config({ 
  path: envPath,
  debug: true
});

if (result.error) {
  console.error('❌ Error loading .env file:', result.error);
} else {
  console.log('✅ .env file loaded successfully');
  console.log('📋 Loaded variables:', Object.keys(result.parsed || {}));
}

const app = express();
const port = process.env.PORT || 3002;

// Debug all environment variables
console.log('\n🔍 Environment Variables Check:');
console.log('MONGODB_URI:', process.env.MONGODB_URI || 'NOT FOUND');
console.log('JWT_SECRET:', process.env.JWT_SECRET ? '***' + process.env.JWT_SECRET.slice(-4) : 'NOT FOUND');

// Check if .env file actually exists
import { existsSync } from 'fs';
if (!existsSync(envPath)) {
  console.error('❌ .env file does not exist at:', envPath);
  process.exit(1);
}

// Validate MongoDB URI
if (!process.env.MONGODB_URI) {
  console.error('\n❌ CRITICAL: MONGODB_URI is undefined');
  process.exit(1);
}

// MongoDB connection
console.log('\n🔄 Attempting MongoDB connection...');
mongoose.connect(process.env.MONGODB_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true
})
.then(() => {
  console.log('✅ MongoDB connected successfully');
})
.catch(err => {
  console.error('❌ MongoDB connection failed:', err.message);
  process.exit(1);
});

app.use(express.json());

// Import User model and JWT utilities
import User from '../models/User.js';
import { generateToken } from '../utils/jwtUtils.js';

// ========== ROUTES ==========

// Home route
app.get('/', (req, res) => {
  res.json({ 
    message: 'Server is running!',
    database: mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected',
    endpoints: {
      'POST /register': 'Create a new user',
      'POST /login': 'Login user',
      'GET /users': 'Get all users',
      'GET /test': 'Test POST route'
    }
  });
});

// TEST POST ROUTE - Simple test
app.post('/test', (req, res) => {
  console.log('📨 Received POST data:', req.body);
  res.json({ 
    success: true,
    message: 'POST request received!',
    data: req.body
  });
});

// REGISTER - Create new user
app.post('/register', async (req, res) => {
  try {
    console.log('📝 Register request:', req.body);
    
    const { name, email, password, age, city } = req.body;

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'User already exists with this email'
      });
    }

    // Create new user
    const user = new User({
      name,
      email,
      password,
      age: age || 0,
      city: city || 'Unknown'
    });

    await user.save();
    console.log('✅ User created:', user._id);

    // Generate JWT token
    const token = generateToken(user._id);

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          age: user.age,
          city: user.city
        },
        token
      }
    });
  } catch (error) {
    console.error('❌ Registration error:', error.message);
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

// LOGIN - Authenticate user
app.post('/login', async (req, res) => {
  try {
    console.log('🔐 Login request:', req.body);
    
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password'
      });
    }

    // Find user by email
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    // Check password
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(400).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    // Generate JWT token
    const token = generateToken(user._id);

    res.json({
      success: true,
      message: 'Login successful',
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          age: user.age,
          city: user.city
        },
        token
      }
    });
  } catch (error) {
    console.error('❌ Login error:', error.message);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// GET ALL USERS
app.get('/users', async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    res.json({
      success: true,
      count: users.length,
      data: users
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

app.listen(port, () => {
  console.log(`\n🚀 Server running on port ${port}`);
  console.log(`📍 http://localhost:${port}`);
  console.log('\n📋 Available POST endpoints:');
  console.log('   POST http://localhost:3002/register');
  console.log('   POST http://localhost:3002/login');
  console.log('   POST http://localhost:3002/test');
});
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, minlength: 6 },
  role: { type: String, enum: ['student', 'teacher'], default: 'student' },
  username: { type: String, default: '' },
  university: { type: String, default: 'Savitribai Phule Pune University (SPPU), Pune' },
  school: { type: String, default: 'Department of Computer Engineering' },
  department: { type: String, default: 'Computer Engineering' },
  designation: { type: String, default: '' },
  year: { type: String, default: 'Junior (6th Sem)' },
  classYear: { type: String, default: 'Class of 2026' },
  semester: { type: String, default: '' },
  gradYear: { type: String, default: '' },
  experience: { type: String, default: '' },
  phone: { type: String, default: '' },
  dob: { type: String, default: '' },
  pronouns: { type: String, default: '' },
  gender: { type: String, default: '' },
  verificationDocName: { type: String, default: '' },
  bio: { type: String, default: '' },
  avatar: { type: String, default: '' },
  profilePicture: { type: String, default: '' },
  coverImage: { type: String, default: '' },
  github: { type: String, default: '' },
  linkedin: { type: String, default: '' },
  portfolio: { type: String, default: '' },
  followers: { type: Number, default: 0 },
  following: { type: Number, default: 0 },
  followerIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  followingIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  cgpa: { type: String, default: '0.00' },
  gpa: { type: Number, default: 0 },
  verified: { type: Boolean, default: true },
  xp: { type: Number, default: 0 },
  streak: { type: Number, default: 0 },
  lastProblemSolvedDate: { type: String, default: '' },
  lastActive: { type: Date, default: Date.now },
  lastSeen: { type: Date, default: Date.now },
  notesUploaded: { type: Number, default: 0 },
  vaultCount: { type: Number, default: 0 },
  feedCount: { type: Number, default: 0 },
  discussionsCount: { type: Number, default: 0 },
  problemsSolved: { type: Number, default: 0 },
  solvedProblems: [{ type: Number }],
  eventsRsvp: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Event' }],
  createdAt: { type: Date, default: Date.now },
}, { timestamps: true });

userSchema.index({ role: 1, name: 1 });
userSchema.index({ xp: -1 });
userSchema.index({ username: 1 });

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);

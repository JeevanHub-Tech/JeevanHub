// backend/scripts/resetDoctorOnboarding.js
const mongoose = require('mongoose');
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const Doctor = require('../models/Doctor');

async function resetOnboarding() {
  const uri = process.env.MDB;
  if (!uri) {
    console.error('Missing process.env.MDB');
    process.exit(1);
  }

  await mongoose.connect(uri);
  console.log('Connected to MongoDB for Doctor Onboarding Reset');

  let doctor = await Doctor.findOne({ email: 'doctor@test.com' });
  if (!doctor) {
    console.error('Doctor doctor@test.com not found!');
    process.exit(1);
  }

  // Set all verification & practice readiness steps to unverified/unconfigured
  doctor.approvalStatus = 'Pending';
  doctor.certificate = '';
  doctor.specialization = [];
  doctor.price = 0;
  doctor.dietPlanFee = 0;
  doctor.upiId = '';
  doctor.bankDetails = {
    accountHolderName: '',
    accountNumber: '',
    ifscCode: '',
    bankName: '',
    upiId: '',
    isSubmitted: false,
  };
  doctor.availableSlots = {
    Monday: [],
    Tuesday: [],
    Wednesday: [],
    Thursday: [],
    Friday: [],
    Saturday: [],
    Sunday: [],
  };

  await doctor.save();
  console.log('✅ Doctor doctor@test.com reset to unverified onboarding state.');
  process.exit(0);
}

resetOnboarding().catch((err) => {
  console.error(err);
  process.exit(1);
});

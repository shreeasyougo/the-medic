import bcrypt from 'bcryptjs'
import db from '../config/db.js'

const DEMO_USERS = [
  {
    name: 'Dr. Sarah Jenkins',
    email: 'doctor@glucolyse.com',
    password: 'Doctor123',
    role: 'Doctor',
    specialty: 'Endocrinology',
    phone: '+1 555-0201',
    date_of_birth: '1980-03-22'
  },
  {
    name: 'John Miller',
    email: 'caretaker@glucolyse.com',
    password: 'Caretaker123',
    role: 'Caretaker',
    phone: '+1 555-0301',
    date_of_birth: '1985-09-10'
  },
  {
    name: 'Emily Davis',
    email: 'patient@glucolyse.com',
    password: 'Patient123',
    role: 'Patient',
    phone: '+1 555-0101',
    date_of_birth: '1992-06-14',
    blood_type: 'O+',
    emergency_contact: 'John Davis (+1 555-0102)'
  }
]

const daysAgo = (d) => new Date(Date.now() - d * 86400000).toISOString()
const hoursAgo = (h) => new Date(Date.now() - h * 3600000).toISOString()

export async function seedDemoData(req, res) {
  try {
    const results = { created: [], skipped: [], errors: [] }
    const userIds = {}

    for (const u of DEMO_USERS) {
      const existing = await db.query('SELECT user_id FROM users WHERE email = $1', [u.email])
      if (existing.rows.length > 0) {
        userIds[u.role] = existing.rows[0].user_id
        results.skipped.push(`${u.role} (${u.email}) already exists`)
        continue
      }

      const hash = await bcrypt.hash(u.password, 10)
      const created = await db.query(
        `INSERT INTO users (name, email, password_hash, role, specialty, phone, date_of_birth, blood_type, emergency_contact)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING user_id`,
        [u.name, u.email, hash, u.role, u.specialty || null, u.phone || null, u.date_of_birth || null, u.blood_type || null, u.emergency_contact || null]
      )
      userIds[u.role] = created.rows[0].user_id
      results.created.push(`${u.role} (${u.email})`)
    }

    const patientId = userIds['Patient']
    const doctorId = userIds['Doctor']
    const caretakerId = userIds['Caretaker']

    if (!patientId) {
      return res.status(500).json({ error: 'Patient user missing', results })
    }

    const existingPat = await db.query('SELECT patient_id FROM patients WHERE patient_id = $1', [patientId])
    if (existingPat.rows.length === 0) {
      await db.query(
        'INSERT INTO patients (patient_id, doctor_id, caretaker_id) VALUES ($1, $2, $3)',
        [patientId, doctorId || null, caretakerId || null]
      )
      results.created.push('patient → doctor/caretaker link')
    } else {
      await db.query(
        'UPDATE patients SET doctor_id = $1, caretaker_id = $2 WHERE patient_id = $3',
        [doctorId || null, caretakerId || null, patientId]
      )
      results.skipped.push('patient link (updated doctor/caretaker)')
    }

    const existingReadings = await db.query(
      'SELECT reading_id FROM sugar_readings WHERE patient_id = $1 LIMIT 1',
      [patientId]
    )
    if (existingReadings.rows.length === 0) {
      const readings = [
        [patientId, 'Breakfast', 'Before Meal', 98,  'Normal', daysAgo(6)],
        [patientId, 'Lunch',     'After Meal',  162, 'High',   daysAgo(6)],
        [patientId, 'Dinner',    'After Meal',  134, 'Normal', daysAgo(5)],
        [patientId, 'Breakfast', 'Before Meal', 75,  'Low',    daysAgo(4)],
        [patientId, 'Lunch',     'Before Meal', 110, 'Normal', daysAgo(4)],
        [patientId, 'Dinner',    'After Meal',  148, 'High',   daysAgo(3)],
        [patientId, 'Breakfast', 'Before Meal', 102, 'Normal', daysAgo(2)],
        [patientId, 'Lunch',     'After Meal',  138, 'Normal', daysAgo(2)],
        [patientId, 'Dinner',    'Before Meal', 95,  'Normal', daysAgo(1)],
        [patientId, 'Breakfast', 'Before Meal', 88,  'Normal', hoursAgo(3)]
      ]
      for (const r of readings) {
        await db.query(
          `INSERT INTO sugar_readings (patient_id, meal_type, timing, sugar_level, status, recorded_at)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          r
        )
      }
      results.created.push(`${readings.length} sugar readings`)
    } else {
      results.skipped.push('sugar readings (already exist)')
    }

    if (doctorId) {
      const existingMsgs = await db.query(
        `SELECT message_id FROM messages
         WHERE (sender_id = $1 AND receiver_id = $2) OR (sender_id = $2 AND receiver_id = $1)
         LIMIT 1`,
        [patientId, doctorId]
      )
      if (existingMsgs.rows.length === 0) {
        await db.query(
          'INSERT INTO messages (sender_id, receiver_id, message_text, sent_at) VALUES ($1, $2, $3, $4)',
          [doctorId, patientId, 'Your morning fasting blood sugars are looking much more stable this week. Keep up the great work!', hoursAgo(6)]
        )
        await db.query(
          'INSERT INTO messages (sender_id, receiver_id, message_text, sent_at) VALUES ($1, $2, $3, $4)',
          [patientId, doctorId, 'Thank you Dr. Sarah! I have been walking for 20 minutes after dinner as well.', hoursAgo(5)]
        )
        await db.query(
          'INSERT INTO messages (sender_id, receiver_id, message_text, sent_at) VALUES ($1, $2, $3, $4)',
          [doctorId, patientId, "Excellent! Exercise after meals really helps with post-meal glucose spikes. Let's keep this up for another week and review.", hoursAgo(4)]
        )
        results.created.push('3 demo messages (patient ↔ doctor)')
      } else {
        results.skipped.push('messages (already exist)')
      }
    }

    const existingRx = await db.query(
      'SELECT prescription_id FROM prescriptions WHERE patient_id = $1 LIMIT 1',
      [patientId]
    )
    if (existingRx.rows.length === 0) {
      const rxList = [
        [patientId, 'Metformin',  '500mg', 'Twice daily', 'With meals', 'Pending'],
        [patientId, 'Jardiance',  '10mg',  'Once daily',  'Morning',    'Pending'],
        [patientId, 'Lisinopril', '5mg',   'Once daily',  'Evening',    'Taken']
      ]
      for (const rx of rxList) {
        await db.query(
          'INSERT INTO prescriptions (patient_id, name, dosage, frequency, time, status) VALUES ($1, $2, $3, $4, $5, $6)',
          rx
        )
      }
      results.created.push('3 demo prescriptions')
    } else {
      results.skipped.push('prescriptions (already exist)')
    }

    const existingNotifs = await db.query(
      'SELECT notification_id FROM notifications WHERE user_id = $1 LIMIT 1',
      [patientId]
    )
    if (existingNotifs.rows.length === 0) {
      await db.query(
        "INSERT INTO notifications (user_id, type, message, is_read) VALUES ($1, 'Alert', $2, false)",
        [patientId, 'Welcome to Glucolyse! Your care team is connected.']
      )
      await db.query(
        "INSERT INTO notifications (user_id, type, message, is_read) VALUES ($1, 'Sugar Check', $2, false)",
        [patientId, 'Reminder: Log your fasting blood sugar first thing in the morning.']
      )
      results.created.push('2 welcome notifications')
    } else {
      results.skipped.push('notifications (already exist)')
    }

    res.json({
      success: true,
      message: 'Demo data seeded successfully',
      accounts: {
        patient:   { email: 'patient@glucolyse.com',   password: 'Patient123' },
        doctor:    { email: 'doctor@glucolyse.com',    password: 'Doctor123' },
        caretaker: { email: 'caretaker@glucolyse.com', password: 'Caretaker123' }
      },
      results
    })
  } catch (err) {
    console.error('Seed error:', err)
    res.status(500).json({ error: 'Seed failed', message: err.message })
  }
}

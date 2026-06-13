import db from '../config/db.js'

export async function getPatients(req, res) {
  const userId = req.user.userId
  try {
    const result = await db.query(
      `SELECT u.user_id, u.name, u.email, u.phone, u.blood_type, u.emergency_contact, u.created_at
       FROM patients p JOIN users u ON p.patient_id = u.user_id
       WHERE p.doctor_id = $1 OR p.caretaker_id = $1
       ORDER BY u.name`,
      [userId]
    )
    res.json(result.rows)
  } catch (err) {
    console.error('getPatients error:', err)
    res.status(500).json({ error: 'Failed to fetch patients' })
  }
}

export async function getPatientById(req, res) {
  const { patientId } = req.params
  try {
    const result = await db.query(
      `SELECT user_id, name, email, role FROM users WHERE user_id = $1 AND role = 'Patient'`,
      [patientId]
    )
    if (result.rows.length === 0) return res.status(404).json({ error: 'Patient not found' })
    res.json(result.rows[0])
  } catch (err) {
    console.error('getPatientById error:', err)
    res.status(500).json({ error: 'Failed to fetch patient' })
  }
}

export async function getMyDoctor(req, res) {
  const patientId = req.user.userId
  try {
    const patResult = await db.query(
      'SELECT doctor_id, caretaker_id FROM patients WHERE patient_id = $1',
      [patientId]
    )
    const pat = patResult.rows[0]

    let doctor = null
    let caretaker = null

    if (pat?.doctor_id) {
      const r = await db.query('SELECT user_id, name, email, role FROM users WHERE user_id = $1', [pat.doctor_id])
      doctor = r.rows[0] || null
    }
    if (pat?.caretaker_id) {
      const r = await db.query('SELECT user_id, name, email, role FROM users WHERE user_id = $1', [pat.caretaker_id])
      caretaker = r.rows[0] || null
    }

    res.json({ doctor, caretaker })
  } catch (err) {
    console.error('getMyDoctor error:', err)
    res.status(500).json({ error: 'Failed to fetch care team' })
  }
}

export async function searchProfessionals(req, res) {
  const { q } = req.query
  if (!q || q.trim().length < 2) return res.json([])
  try {
    const term = `%${q.toLowerCase()}%`
    const result = await db.query(
      `SELECT user_id, name, email, role FROM users
       WHERE role IN ('Doctor', 'Caretaker') AND (LOWER(name) LIKE $1 OR LOWER(email) LIKE $1)`,
      [term]
    )
    res.json(result.rows)
  } catch (err) {
    console.error('searchProfessionals error:', err)
    res.status(500).json({ error: 'Search failed' })
  }
}

export async function sendConnectionRequest(req, res) {
  const { toId } = req.body
  const fromId = req.user.userId
  if (!toId) return res.status(400).json({ error: 'Target user required' })
  try {
    const existing = await db.query(
      `SELECT request_id FROM connection_requests WHERE from_id = $1 AND to_id = $2 AND status = 'pending'`,
      [fromId, toId]
    )
    if (existing.rows.length > 0) return res.json({ success: true, alreadySent: true })

    await db.query(
      `INSERT INTO connection_requests (from_id, to_id, status) VALUES ($1, $2, 'pending')`,
      [fromId, toId]
    )
    res.json({ success: true })
  } catch (err) {
    console.error('sendConnectionRequest error:', err)
    res.status(500).json({ error: 'Failed to send request' })
  }
}

export async function getPendingRequests(req, res) {
  const userId = req.user.userId
  try {
    const result = await db.query(
      `SELECT cr.*, u.name as patient_name, u.email as patient_email, u.photo_url as patient_photo
       FROM connection_requests cr
       JOIN users u ON cr.from_id = u.user_id
       WHERE cr.to_id = $1 AND cr.status = 'pending'`,
      [userId]
    )
    res.json(result.rows)
  } catch (err) {
    console.error('getPendingRequests error:', err)
    res.status(500).json({ error: 'Failed to fetch pending requests' })
  }
}

export async function respondToRequest(req, res) {
  const { requestId, action } = req.body
  const userId = req.user.userId
  if (!requestId || !['accept', 'reject'].includes(action)) {
    return res.status(400).json({ error: 'Invalid request' })
  }
  try {
    const crResult = await db.query(
      'SELECT * FROM connection_requests WHERE request_id = $1 AND to_id = $2',
      [requestId, userId]
    )
    const cr = crResult.rows[0]
    if (!cr) return res.status(404).json({ error: 'Request not found' })

    if (action === 'accept') {
      const roleResult = await db.query('SELECT role FROM users WHERE user_id = $1', [userId])
      const role = roleResult.rows[0]?.role

      const patResult = await db.query('SELECT patient_id FROM patients WHERE patient_id = $1', [cr.from_id])

      if (patResult.rows.length === 0) {
        await db.query(
          'INSERT INTO patients (patient_id, doctor_id, caretaker_id) VALUES ($1, $2, $3)',
          [cr.from_id, role === 'Doctor' ? userId : null, role === 'Caretaker' ? userId : null]
        )
      } else if (role === 'Doctor') {
        await db.query('UPDATE patients SET doctor_id = $1 WHERE patient_id = $2', [userId, cr.from_id])
      } else if (role === 'Caretaker') {
        await db.query('UPDATE patients SET caretaker_id = $1 WHERE patient_id = $2', [userId, cr.from_id])
      }
    }

    const newStatus = action === 'accept' ? 'accepted' : 'rejected'
    await db.query('UPDATE connection_requests SET status = $1 WHERE request_id = $2', [newStatus, requestId])
    res.json({ success: true })
  } catch (err) {
    console.error('respondToRequest error:', err)
    res.status(500).json({ error: 'Failed to process request' })
  }
}

export async function getMyRequests(req, res) {
  const fromId = req.user.userId
  try {
    const result = await db.query(
      `SELECT cr.*, u.name as to_name, u.email as to_email, u.role as to_role, u.photo_url as to_photo
       FROM connection_requests cr
       JOIN users u ON cr.to_id = u.user_id
       WHERE cr.from_id = $1`,
      [fromId]
    )
    res.json(result.rows)
  } catch (err) {
    console.error('getMyRequests error:', err)
    res.status(500).json({ error: 'Failed to fetch requests' })
  }
}

export async function updatePatientContact(req, res) {
  const { patientId } = req.params
  const caregiverId = req.user.userId
  const { phone, emergencyContact } = req.body
  try {
    const link = await db.query(
      'SELECT patient_id FROM patients WHERE patient_id = $1 AND (doctor_id = $2 OR caretaker_id = $2)',
      [patientId, caregiverId]
    )
    if (link.rows.length === 0) return res.status(403).json({ error: 'Not authorized to update this patient' })

    const result = await db.query(
      `UPDATE users SET
        phone = COALESCE($1, phone),
        emergency_contact = COALESCE($2, emergency_contact)
       WHERE user_id = $3
       RETURNING user_id, name, phone, emergency_contact`,
      [phone ?? null, emergencyContact ?? null, patientId]
    )
    const data = result.rows[0]
    res.json({ user_id: data.user_id, name: data.name, phone: data.phone, emergencyContact: data.emergency_contact })
  } catch (err) {
    console.error('updatePatientContact error:', err)
    res.status(500).json({ error: 'Failed to update patient contact' })
  }
}

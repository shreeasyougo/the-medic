import db from '../config/db.js'

export async function getPrescriptions(req, res) {
  const { patientId } = req.params
  try {
    const result = await db.query(
      'SELECT * FROM prescriptions WHERE patient_id = $1 ORDER BY created_at ASC',
      [patientId]
    )
    res.json(result.rows)
  } catch (err) {
    console.error('getPrescriptions error:', err)
    res.status(500).json({ error: 'Failed to fetch prescriptions' })
  }
}

export async function addPrescription(req, res) {
  const { patientId, name, dosage, frequency, time } = req.body
  if (!patientId || !name || !dosage) {
    return res.status(400).json({ error: 'patientId, name, and dosage are required' })
  }
  try {
    const result = await db.query(
      `INSERT INTO prescriptions (patient_id, name, dosage, frequency, time, status)
       VALUES ($1, $2, $3, $4, $5, 'Pending') RETURNING *`,
      [patientId, name, dosage, frequency || 'Once daily', time || '']
    )
    res.status(201).json(result.rows[0])
  } catch (err) {
    console.error('addPrescription error:', err)
    res.status(500).json({ error: 'Failed to add prescription' })
  }
}

export async function deletePrescription(req, res) {
  const { id } = req.params
  try {
    await db.query('DELETE FROM prescriptions WHERE prescription_id = $1', [id])
    res.json({ success: true })
  } catch (err) {
    console.error('deletePrescription error:', err)
    res.status(500).json({ error: 'Failed to delete prescription' })
  }
}

export async function updatePrescription(req, res) {
  const { id } = req.params
  const { name, dosage, frequency, time } = req.body
  try {
    const result = await db.query(
      `UPDATE prescriptions SET
        name = COALESCE($1, name),
        dosage = COALESCE($2, dosage),
        frequency = COALESCE($3, frequency),
        time = COALESCE($4, time)
       WHERE prescription_id = $5 RETURNING *`,
      [name ?? null, dosage ?? null, frequency ?? null, time ?? null, id]
    )
    res.json(result.rows[0])
  } catch (err) {
    console.error('updatePrescription error:', err)
    res.status(500).json({ error: 'Failed to update prescription' })
  }
}

export async function togglePrescriptionStatus(req, res) {
  const { id } = req.params
  try {
    const current = await db.query('SELECT status FROM prescriptions WHERE prescription_id = $1', [id])
    if (current.rows.length === 0) return res.status(404).json({ error: 'Not found' })

    const newStatus = current.rows[0].status === 'Taken' ? 'Pending' : 'Taken'
    const result = await db.query(
      'UPDATE prescriptions SET status = $1 WHERE prescription_id = $2 RETURNING *',
      [newStatus, id]
    )
    res.json(result.rows[0])
  } catch (err) {
    console.error('togglePrescriptionStatus error:', err)
    res.status(500).json({ error: 'Failed to update prescription status' })
  }
}

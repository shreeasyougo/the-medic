import db from '../config/db.js'
import { sendBloodSugarAlert } from '../services/notificationService.js'
import { emitToUser } from '../socketManager.js'

function calcStatus(level) {
  if (level < 80) return 'Low'
  if (level > 140) return 'High'
  return 'Normal'
}

export async function addReading(req, res) {
  const { mealType, timing, sugarLevel } = req.body
  const patientId = req.user.userId
  if (!mealType || !timing || !sugarLevel) {
    return res.status(400).json({ error: 'All fields required' })
  }
  const level = parseInt(sugarLevel)
  const status = calcStatus(level)
  try {
    const result = await db.query(
      `INSERT INTO sugar_readings (patient_id, meal_type, timing, sugar_level, status)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [patientId, mealType, timing, level, status]
    )
    const data = result.rows[0]
    res.status(201).json(data)

    emitToUser(patientId, 'newReading', data)

    db.query('SELECT doctor_id, caretaker_id FROM patients WHERE patient_id = $1', [patientId])
      .then(r => {
        const pat = r.rows[0]
        if (!pat) return
        if (pat.doctor_id) emitToUser(pat.doctor_id, 'newReading', { ...data, patient_id: patientId })
        if (pat.caretaker_id && pat.caretaker_id !== pat.doctor_id) emitToUser(pat.caretaker_id, 'newReading', { ...data, patient_id: patientId })
      })
      .catch(() => {})

    if (status !== 'Normal') {
      sendBloodSugarAlert(patientId, level, mealType, timing).catch(err =>
        console.error('[AutoAlert] Blood sugar alert error:', err.message)
      )
    }
  } catch (err) {
    console.error('addReading error:', err)
    res.status(500).json({ error: 'Failed to add reading' })
  }
}

export async function getReadings(req, res) {
  const { patientId } = req.params
  const { filter } = req.query
  const daysMap = { weekly: 7, yearly: 365 }
  const days = daysMap[filter] || 30
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
  try {
    const result = await db.query(
      `SELECT * FROM sugar_readings WHERE patient_id = $1 AND recorded_at >= $2 ORDER BY recorded_at ASC`,
      [patientId, cutoff]
    )
    res.json(result.rows)
  } catch (err) {
    console.error('getReadings error:', err)
    res.status(500).json({ error: 'Failed to fetch readings' })
  }
}

export async function getStats(req, res) {
  const { patientId } = req.params
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
  try {
    const result = await db.query(
      `SELECT sugar_level FROM sugar_readings WHERE patient_id = $1 AND recorded_at >= $2`,
      [patientId, cutoff]
    )
    if (result.rows.length === 0) {
      return res.json({ avg_level: null, min_level: null, max_level: null, total_readings: 0 })
    }
    const levels = result.rows.map(r => r.sugar_level)
    const avg = Math.round(levels.reduce((a, b) => a + b, 0) / levels.length)
    const min = Math.min(...levels)
    const max = Math.max(...levels)
    res.json({ avg_level: avg, min_level: min, max_level: max, total_readings: levels.length })
  } catch (err) {
    console.error('getStats error:', err)
    res.status(500).json({ error: 'Failed to fetch stats' })
  }
}

export async function deleteReading(req, res) {
  const { readingId } = req.params
  const patientId = req.user.userId
  try {
    await db.query(
      'DELETE FROM sugar_readings WHERE reading_id = $1 AND patient_id = $2',
      [readingId, patientId]
    )
    res.json({ success: true })
  } catch (err) {
    console.error('deleteReading error:', err)
    res.status(500).json({ error: 'Failed to delete reading' })
  }
}

export async function getMealAverages(req, res) {
  const { patientId } = req.params
  try {
    const result = await db.query(
      'SELECT meal_type, sugar_level FROM sugar_readings WHERE patient_id = $1',
      [patientId]
    )
    const grouped = {}
    result.rows.forEach(r => {
      if (!grouped[r.meal_type]) grouped[r.meal_type] = []
      grouped[r.meal_type].push(r.sugar_level)
    })
    const rows = Object.entries(grouped)
      .map(([meal_type, levels]) => ({
        meal_type,
        average: Math.round(levels.reduce((a, b) => a + b, 0) / levels.length),
        count: levels.length
      }))
      .sort((a, b) => a.meal_type.localeCompare(b.meal_type))
    res.json(rows)
  } catch (err) {
    console.error('getMealAverages error:', err)
    res.status(500).json({ error: 'Failed to fetch meal averages' })
  }
}

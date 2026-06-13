import db from '../config/db.js'
import { sendNotificationToUser } from '../services/notificationService.js'

export async function getNotifications(req, res) {
  const userId = req.user.userId
  try {
    const result = await db.query(
      `SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [userId]
    )
    res.json(result.rows)
  } catch (err) {
    console.error('getNotifications error:', err)
    res.status(500).json({ error: 'Failed to fetch notifications' })
  }
}

export async function getUnreadCount(req, res) {
  const userId = req.user.userId
  try {
    const result = await db.query(
      `SELECT COUNT(*) as count FROM notifications WHERE user_id = $1 AND is_read = false`,
      [userId]
    )
    res.json({ count: parseInt(result.rows[0]?.count || 0) })
  } catch (err) {
    console.error('getUnreadCount error:', err)
    res.status(500).json({ error: 'Failed to fetch count' })
  }
}

export async function markRead(req, res) {
  const { id } = req.params
  try {
    await db.query('UPDATE notifications SET is_read = true WHERE notification_id = $1', [id])
    res.json({ success: true })
  } catch (err) {
    console.error('markRead error:', err)
    res.status(500).json({ error: 'Failed to mark as read' })
  }
}

export async function markAllRead(req, res) {
  const userId = req.user.userId
  try {
    await db.query('UPDATE notifications SET is_read = true WHERE user_id = $1', [userId])
    res.json({ success: true })
  } catch (err) {
    console.error('markAllRead error:', err)
    res.status(500).json({ error: 'Failed to mark all as read' })
  }
}

export async function saveFCMToken(req, res) {
  const userId = req.user.userId
  const { token } = req.body
  if (!token) return res.status(400).json({ error: 'Token required' })
  try {
    await db.query('UPDATE users SET fcm_token = $1 WHERE user_id = $2', [token, userId])
    res.json({ success: true })
  } catch (err) {
    console.error('saveFCMToken error:', err)
    res.status(500).json({ error: 'Failed to save token' })
  }
}

export async function removeFCMToken(req, res) {
  const userId = req.user.userId
  try {
    await db.query('UPDATE users SET fcm_token = NULL WHERE user_id = $1', [userId])
    res.json({ success: true })
  } catch (err) {
    console.error('removeFCMToken error:', err)
    res.status(500).json({ error: 'Failed to remove token' })
  }
}

export async function pushToUser(req, res) {
  const { userId, title, body, type = 'Alert' } = req.body
  if (!userId || !title || !body) {
    return res.status(400).json({ error: 'userId, title, and body are required' })
  }
  try {
    const result = await sendNotificationToUser(userId, title, body, type)
    if (result.success) {
      return res.json({ success: true, pushed: true, messageId: result.messageId })
    }
    return res.json({ success: true, pushed: false, reason: result.reason })
  } catch (err) {
    res.status(500).json({ error: 'Push failed', message: err.message })
  }
}

export async function testPushNotification(req, res) {
  const userId = req.user.userId
  const { title = 'Glucolyse Test', body = 'Push notifications are working!' } = req.body
  try {
    const result = await sendNotificationToUser(userId, title, body, 'Alert')
    if (result.success) {
      res.json({ success: true, messageId: result.messageId })
    } else {
      res.status(400).json({ success: false, reason: result.reason, message: result.message })
    }
  } catch (err) {
    res.status(500).json({ error: 'Test failed', message: err.message })
  }
}

export async function sendNotification(req, res) {
  const { userId, type, message } = req.body
  if (!userId || !type || !message) {
    return res.status(400).json({ error: 'All fields required' })
  }
  try {
    const result = await db.query(
      `INSERT INTO notifications (user_id, type, message) VALUES ($1, $2, $3) RETURNING *`,
      [userId, type, message]
    )
    res.status(201).json(result.rows[0])
  } catch (err) {
    console.error('sendNotification error:', err)
    res.status(500).json({ error: 'Failed to send notification' })
  }
}

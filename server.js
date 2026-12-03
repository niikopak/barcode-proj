const express = require('express');
const path = require('path');
const { Pool } = require('pg');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' })); // Увеличенный лимит для сохранения картинок в Base64

// 1. Раздаем фронтенд (ваш index.html) из папки 'public'
app.use(express.static(path.join(__dirname, 'public')));

// 2. Настройки подключения к PostgreSQL
const pool = new Pool({
  user: 'postgres',
  host: 'localhost',
  database: 'barcode_studio',
  password: '25450',
  port: 5432,
});

// 3. Маршрут: Сохранить операцию ("Создать" или "Расшифровать")
app.post('/api/barcodes', async (req, res) => {
  const { action_type, format, content, is_file, barcode_image_base64 } = req.body;

  try {
    // Находим ID формата в справочнике по его названию ('Code 128', 'QR Code' и т.д.)
    const formatRes = await pool.query(
      'SELECT id FROM barcode_formats WHERE display_name = $1 OR code = $1 LIMIT 1',
      [format]
    );
    const formatId = formatRes.rows.length > 0 ? formatRes.rows[0].id : null;

    // Записываем операцию в таблицу barcode_operations
    const result = await pool.query(
      `INSERT INTO barcode_operations 
       (format_id, action_type, content, is_file, barcode_image_base64) 
       VALUES ($1, $2, $3, $4, $5) 
       RETURNING *`,
      [formatId, action_type.toUpperCase(), content, is_file || false, barcode_image_base64 || null]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Ошибка при сохранении операции:', err);
    res.status(500).json({ error: 'Ошибка записи в базу данных' });
  }
});

// 4. Маршрут: Получить историю последних 20 операций
app.get('/api/barcodes', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT o.id, o.action_type, f.display_name AS format, o.content, o.is_file, o.created_at
      FROM barcode_operations o
      LEFT JOIN barcode_formats f ON o.format_id = f.id
      ORDER BY o.created_at DESC
      LIMIT 20
    `);
    res.json(result.rows);
  } catch (err) {
    console.error('Ошибка при получении истории:', err);
    res.status(500).json({ error: 'Ошибка чтения данных' });
  }
});

// 5. Маршрут: Увеличить и получить счётчик посетителей
app.post('/api/visitors', async (req, res) => {
  try {
    const result = await pool.query(`
      UPDATE site_stats 
      SET metric_value = metric_value + 1, updated_at = CURRENT_TIMESTAMP 
      WHERE metric_key = 'visitors_count' 
      RETURNING metric_value
    `);
    res.json({ visitors: result.rows[0]?.metric_value || 0 });
  } catch (err) {
    console.error('Ошибка счётчика:', err);
    res.status(500).json({ error: 'Ошибка обновления счётчика' });
  }
});

// 6. Запуск сервера для доступа из сети (с ноутбука)
const PORT = 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Сервер запущен! Локально: http://localhost:${PORT}`);
});

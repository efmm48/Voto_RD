import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Database Connection (MySQL)
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'votord_db',
  port: parseInt(process.env.DB_PORT || '3306'),
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Test connection
pool.getConnection()
  .then(conn => {
    console.log('✅ Conectado a MySQL exitosamente en ' + (process.env.DB_HOST || 'localhost'));
    conn.release();
  })
  .catch(err => {
    console.error('❌ Error al conectar a MySQL:', err.message);
    console.log('Asegúrese de que MySQL esté corriendo y que las credenciales en .env sean correctas.');
    console.log('Si está en la vista previa de AI Studio, recuerde que localhost se refiere al contenedor, no a su PC local.');
  });

async function startServer() {
  const app = express();
  app.use(express.json());
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  const PORT = 3000;
  const JWT_SECRET = process.env.JWT_SECRET || 'voto_rd_secret_key_2026';

  // Middleware: Auth
  const authenticateToken = (req: any, res: any, next: any) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.sendStatus(401);

    jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
      if (err) return res.sendStatus(403);
      req.user = user;
      next();
    });
  };

  // Socket.io Logic
  io.on('connection', (socket) => {
    console.log('Node/Client connected:', socket.id);

    socket.on('NODE_JOIN', async (data) => {
      try {
        await pool.execute(
          'INSERT INTO nodes (node_id, name, status) VALUES (?, ?, "online") ON DUPLICATE KEY UPDATE status="online"',
          [data.id, data.name]
        );
        const [nodes] = await pool.execute('SELECT * FROM nodes');
        io.emit('NODE_LIST_UPDATE', nodes);
      } catch (err) {
        console.error('Error joining node:', err);
      }
    });

    socket.on('disconnect', async () => {
      console.log('Client disconnected:', socket.id);
    });
  });

  // --- API ROUTES ---

  // Auth: Login
  app.post('/api/auth/login', async (req, res) => {
    const { email, password, cedula, role } = req.body;
    try {
      let user: any;
      if (role === 'voter') {
        const [rows]: any = await pool.execute('SELECT * FROM users WHERE cedula = ?', [cedula]);
        user = rows[0];
        if (!user) {
          await pool.execute('INSERT INTO users (cedula, role, name) VALUES (?, "voter", ?)', [cedula, `Votante ${cedula}`]);
          const [newRows]: any = await pool.execute('SELECT * FROM users WHERE cedula = ?', [cedula]);
          user = newRows[0];
        }
      } else {
        const [rows]: any = await pool.execute('SELECT * FROM users WHERE email = ?', [email]);
        user = rows[0];
        if (!user || !await bcrypt.compare(password, user.password)) {
          return res.status(401).json({ message: 'Credenciales inválidas' });
        }
      }

      const token = jwt.sign({ id: user.id, role: user.role, email: user.email }, JWT_SECRET);
      res.json({ token, user: { id: user.id, name: user.name, role: user.role, cedula: user.cedula } });
    } catch (err: any) {
      console.error('Login error:', err);
      res.status(500).json({ error: err.message || 'Error interno del servidor' });
    }
  });

  // Candidates: Get All
  app.get('/api/candidates', async (req, res) => {
    try {
      const [rows] = await pool.execute('SELECT * FROM candidates');
      res.json(rows);
    } catch (err: any) {
      console.error('Get candidates error:', err);
      res.status(500).json({ error: err.message || 'Error al obtener candidatos' });
    }
  });

  // Blockchain: Get Chain
  app.get('/api/blockchain', async (req, res) => {
    try {
      const [rows] = await pool.execute('SELECT * FROM blockchain ORDER BY block_index ASC');
      res.json(rows);
    } catch (err: any) {
      console.error('Get blockchain error:', err);
      res.status(500).json({ error: err.message || 'Error al obtener blockchain' });
    }
  });

  // Voting: Submit Vote
  app.post('/api/vote', authenticateToken, async (req, res) => {
    const { candidateId, voterId, previousHash, hash, timestamp, signature } = req.body;
    try {
      const [voted]: any = await pool.execute('SELECT id FROM blockchain WHERE voter_id = ?', [voterId]);
      if (voted.length > 0) return res.status(400).json({ message: 'Ya ha emitido su voto' });

      const [lastBlock]: any = await pool.execute('SELECT MAX(block_index) as lastIndex FROM blockchain');
      const nextIndex = (lastBlock[0].lastIndex || 0) + 1;

      await pool.execute(
        'INSERT INTO blockchain (block_index, timestamp, voter_id, candidate_id, previous_hash, hash, signature) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [nextIndex, timestamp, voterId, candidateId, previousHash, hash, signature]
      );

      await pool.execute('UPDATE candidates SET votes_count = votes_count + 1 WHERE id = ?', [candidateId]);

      const newBlock = { block_index: nextIndex, timestamp, voter_id: voterId, candidate_id: candidateId, hash };
      io.emit('VOTE_BROADCAST', newBlock);

      res.json({ success: true, block: newBlock });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Error al procesar el voto' });
    }
  });

  // Stats: Get Summary
  app.get('/api/stats', async (req, res) => {
    try {
      const [candidates]: any = await pool.execute('SELECT * FROM candidates');
      const [totalVotes]: any = await pool.execute('SELECT COUNT(*) as total FROM blockchain');
      const [nodes]: any = await pool.execute('SELECT COUNT(*) as total FROM nodes WHERE status="online"');
      
      res.json({
        candidates,
        totalVotes: totalVotes[0].total,
        activeNodes: nodes[0].total
      });
    } catch (err: any) {
      console.error('Get stats error:', err);
      res.status(500).json({ error: err.message || 'Error al obtener estadísticas' });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
});

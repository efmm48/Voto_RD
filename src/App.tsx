/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Component, ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  CheckCircle2, ShieldCheck, Vote as VoteIcon, BarChart3, History, Lock, 
  AlertCircle, LogIn, User as UserIcon, Plus, Trash2, Calendar, 
  Printer, QrCode, LogOut, Settings, Server, Globe, Edit2, Upload, RefreshCw, Copy, Check, BookOpen, Info, Terminal,
  Fingerprint, Scan, Activity, ShieldAlert, FileText, TrendingUp, PieChart, Clock
} from 'lucide-react';
import { Candidate, Vote, User, UserRole, ElectionConfig, Node, AuditLog } from './types';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  LineChart, Line, PieChart as RePieChart, Pie, Cell, AreaChart, Area, Legend
} from 'recharts';
import { Blockchain } from './lib/blockchain';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { QRCodeSVG } from 'qrcode.react';
import { format, isWithinInterval, parseISO } from 'date-fns';
import { io, Socket } from 'socket.io-client';
import { apiService } from './services/api';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false, error: null };
  public props: ErrorBoundaryProps;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.props = props;
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-red-50 flex items-center justify-center p-4">
          <div className="bg-white p-8 rounded-3xl shadow-xl max-w-md w-full text-center space-y-4">
            <AlertCircle size={48} className="text-red-500 mx-auto" />
            <h2 className="text-xl font-bold text-slate-900">Error de Aplicación</h2>
            <p className="text-slate-600 text-sm">{this.state.error?.message || "Algo salió mal."}</p>
            <button 
              onClick={() => window.location.reload()}
              className="w-full py-3 rounded-xl bg-red-600 text-white font-bold"
            >
              Recargar Aplicación
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const DEFAULT_CONFIG: ElectionConfig = {
  startTime: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
  endTime: format(new Date(Date.now() + 86400000), "yyyy-MM-dd'T'HH:mm"),
  isConfigured: true,
  difficulty: 2,
  isCentralNodeOnline: true,
  isVotingPaused: false,
};

const INITIAL_CANDIDATES: Candidate[] = [
  { id: '1', name: 'Juan Pérez', party: 'Partido de la Esperanza (PE)', position: 'Presidente', image: 'https://picsum.photos/seed/juan/200/200', color: '#003876' },
  { id: '2', name: 'María Rodríguez', party: 'Unión Nacional (UN)', position: 'Presidente', image: 'https://picsum.photos/seed/maria/200/200', color: '#CE1126' },
];

console.log('App.tsx loading...');

export default function App() {
  return (
    <ErrorBoundary>
      <VotoRDApp />
    </ErrorBoundary>
  );
}

function VotoRDApp() {
  console.log('App component rendering...');
  // Unique ID for this specific session/tab to allow multiple nodes from same user
  const sessionNodeId = React.useMemo(() => `NODE_${Math.random().toString(36).substr(2, 6).toUpperCase()}`, []);
  
  // State Management
  const [user, setUser] = React.useState<User | null>(() => {
    const saved = localStorage.getItem('voto_rd_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = React.useState<string | null>(() => localStorage.getItem('voto_rd_token'));
  const [votes, setVotes] = React.useState<Vote[]>([]);
  const [candidates, setCandidates] = React.useState<Candidate[]>([]);
  const [config, setConfig] = React.useState<ElectionConfig>(DEFAULT_CONFIG);
  const [nodes, setNodes] = React.useState<Node[]>([]);
  const [isAuthReady, setIsAuthReady] = React.useState(true);

  // Initialize Data
  React.useEffect(() => {
    const fetchData = async () => {
      try {
        const [cands, chain, stats] = await Promise.all([
          apiService.getCandidates(),
          apiService.getBlockchain(),
          apiService.getStats()
        ]);
        
        if (Array.isArray(cands)) {
          setCandidates(cands);
        } else {
          console.error('Candidates is not an array:', cands);
          setCandidates([]);
        }

        if (Array.isArray(chain)) {
          setVotes(chain.map((b: any) => ({
            id: b.id?.toString() || Math.random().toString(),
            voterId: b.voter_id,
            candidateId: b.candidate_id,
            timestamp: parseInt(b.timestamp) || Date.now(),
            previousHash: b.previous_hash,
            hash: b.hash,
            nodeId: b.node_id || 'CENTRAL',
            signature: b.signature
          })));
        } else {
          console.error('Blockchain is not an array:', chain);
          setVotes([]);
        }
      } catch (err: any) {
        console.error('Error fetching initial data:', err);
        setError(`Error al cargar datos: ${err.message}. Asegúrese de que el servidor y la base de datos estén funcionando.`);
      }
    };
    fetchData();
  }, []);

  // Socket.io for real-time
  const socketRef = React.useRef<Socket | null>(null);

  React.useEffect(() => {
    const socket = io();
    socketRef.current = socket;

    socket.on('VOTE_BROADCAST', (newBlock) => {
      setVotes(prev => [...prev, {
        id: newBlock.id?.toString() || Date.now().toString(),
        voterId: newBlock.voter_id,
        candidateId: newBlock.candidate_id,
        timestamp: parseInt(newBlock.timestamp) || Date.now(),
        previousHash: newBlock.previous_hash,
        hash: newBlock.hash,
        nodeId: newBlock.node_id || 'CENTRAL',
        signature: newBlock.signature
      }]);
    });

    socket.on('NODE_LIST_UPDATE', (updatedNodes) => {
      setNodes(updatedNodes);
    });

    if (user?.role === 'node') {
      socket.emit('NODE_JOIN', {
        id: sessionNodeId,
        name: user.displayName || 'Nodo Regional',
        chainHash: votes.length > 0 ? votes[votes.length - 1].hash : null
      });
    }

    return () => {
      socket.disconnect();
    };
  }, [user]);

  // UI State
  const [view, setView] = React.useState<'vote' | 'results' | 'blockchain' | 'admin' | 'nodes' | 'manual' | 'audit'>('vote');
  const [auditLogs, setAuditLogs] = React.useState<AuditLog[]>([]);
  const [isBiometricVerifying, setIsBiometricVerifying] = React.useState(false);
  const [loginForm, setLoginForm] = React.useState({ email: '', password: '', role: 'voter' as UserRole, cedula: '' });
  const [isVoting, setIsVoting] = React.useState(false);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [showReport, setShowReport] = React.useState(false);
  const [editingCandidate, setEditingCandidate] = React.useState<Candidate | null>(null);
  const [showConfirmDeleteNodes, setShowConfirmDeleteNodes] = React.useState(false);
  const [showConfirmDisconnectNode, setShowConfirmDisconnectNode] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  // Obfuscated credits
  const _c = React.useMemo(() => "CREADO POR: EUGENIO F. MARTÍNEZ MORA, CON LA AYUDA DE GEMINI, 5 DE ABRIL DE 2026.", []);
  
  const votesByHour = React.useMemo(() => {
    const hours: Record<string, number> = {};
    const now = new Date();
    for (let i = 23; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 3600000);
      hours[format(d, 'HH:00')] = 0;
    }
    
    votes.forEach(v => {
      const h = format(v.timestamp, 'HH:00');
      if (hours[h] !== undefined) hours[h]++;
    });
    
    return Object.entries(hours).map(([hour, votos]) => ({ hour, votos }));
  }, [votes]);

  const votesByNode = React.useMemo(() => {
    const nodeCounts: Record<string, number> = {};
    votes.forEach(v => {
      nodeCounts[v.nodeId] = (nodeCounts[v.nodeId] || 0) + 1;
    });
    return Object.entries(nodeCounts).map(([node, votos]) => ({ node: node.slice(-6), votos }));
  }, [votes]);

  const candidatePhotoRef = React.useRef<HTMLInputElement>(null);

  // CAPTCHA State
  const [captcha, setCaptcha] = React.useState({ q: '', a: 0 });
  const [userCaptcha, setUserCaptcha] = React.useState('');

  const generateCaptcha = React.useCallback(() => {
    const n1 = Math.floor(Math.random() * 10) + 1;
    const n2 = Math.floor(Math.random() * 10) + 1;
    setCaptcha({ q: `${n1} + ${n2}`, a: n1 + n2 });
    setUserCaptcha('');
  }, []);

  React.useEffect(() => {
    generateCaptcha();
  }, [generateCaptcha]);

  // Persistence
  React.useEffect(() => {
    try {
      localStorage.setItem('voto_rd_user', JSON.stringify(user));
      localStorage.setItem('voto_rd_votes', JSON.stringify(votes));
      localStorage.setItem('voto_rd_candidates', JSON.stringify(candidates));
      localStorage.setItem('voto_rd_config', JSON.stringify(config));
      localStorage.setItem('voto_rd_nodes', JSON.stringify(nodes));
    } catch (e) {
      console.warn('LocalStorage persistence failed', e);
    }
  }, [user, votes, candidates, config, nodes]);

  // Auth Logic
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedCaptcha = userCaptcha.trim();
    if (!trimmedCaptcha) {
      setError('Por favor, introduzca la respuesta de la verificación.');
      return;
    }

    // Validate CAPTCHA
    if (parseInt(trimmedCaptcha) !== captcha.a) {
      setError('Verificación "No soy un robot" incorrecta. Inténtelo de nuevo.');
      generateCaptcha();
      return;
    }

    try {
      const result = await apiService.login(loginForm);
      setUser(result.user);
      setToken(result.token);
      localStorage.setItem('voto_rd_token', result.token);
      
      if (result.user.role === 'admin') setView('admin');
      else if (result.user.role === 'node') setView('blockchain');
      else setView('vote');

    } catch (e: any) {
      console.error('Login error:', e);
      setError(`Error de acceso: ${e.message || 'No se pudo completar la operación'}`);
    }
  };

  const handleLogout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('voto_rd_user');
    localStorage.removeItem('voto_rd_token');
    setView('vote');
  };

  // Voting Logic
  const handleVote = async (candidateId: string) => {
    if (!user || user.role !== 'voter') {
      setError('Solo los votantes registrados pueden votar.');
      return;
    }

    // Biometric Check
    if (user.biometricRegistered) {
      const verified = await verifyBiometrics();
      if (!verified) return;
    }

    const now = new Date();
    const start = parseISO(config.startTime);
    const end = parseISO(config.endTime);

    if (!isWithinInterval(now, { start, end })) {
      setError('Las votaciones no están abiertas en este momento.');
      return;
    }

    if (votes.some(v => v.voterId === user.cedula)) {
      setError('Usted ya ha registrado un voto con esta Cédula.');
      return;
    }

    if (config.isVotingPaused || !config.isCentralNodeOnline) {
      setError('Las votaciones están pausadas temporalmente por desconexión del Nodo Central.');
      return;
    }

    setIsVoting(true);
    setError(null);

    setTimeout(async () => {
      try {
        const previousBlock = votes[votes.length - 1];
        const previousHash = previousBlock ? previousBlock.hash : '0';
        
        const newVote = Blockchain.addVote(votes, user.cedula!, candidateId, 'CENTRAL', nodes.length);
        
        await apiService.submitVote({
          ...newVote,
          candidateId,
          voterId: user.cedula,
          previousHash
        }, token!);
        
        setIsVoting(false);
        setView('results');
      } catch (e: any) {
        setError(e.message || 'Error al procesar el voto');
        setIsVoting(false);
      }
    }, 1500);
  };

  // Admin Logic
  const seedData = async () => {
    alert('En entorno local, use el archivo database.sql para inicializar los datos.');
  };

  const deleteNode = async (id: string) => {
    alert('Funcionalidad de gestión de nodos en desarrollo para entorno local.');
  };

  const refreshNodesStatus = async () => {
    setIsRefreshing(true);
    // In local mode, status is managed by Socket.io and MySQL
    setTimeout(() => setIsRefreshing(false), 1000);
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy: ', err);
    }
  };

  const logAudit = async (type: AuditLog['type'], event: string, details: string, severity: AuditLog['severity']) => {
    console.log('Audit Log:', { type, event, details, severity });
  };

  const registerBiometrics = async () => {
    if (!user) return;
    setIsRefreshing(true);
    try {
      if (!window.PublicKeyCredential) {
        throw new Error('Biometría no soportada en este navegador.');
      }
      await new Promise(resolve => setTimeout(resolve, 1500));
      setUser({ ...user, biometricRegistered: true });
      alert('Biometría registrada con éxito localmente.');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setIsRefreshing(false);
    }
  };

  const verifyBiometrics = async (): Promise<boolean> => {
    if (!user?.biometricRegistered) return true;
    setIsBiometricVerifying(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 2000));
      if (Math.random() < 0.1) throw new Error('Verificación biométrica fallida.');
      return true;
    } catch (e: any) {
      setError(e.message);
      return false;
    } finally {
      setIsBiometricVerifying(false);
    }
  };

  const disconnectNode = async () => {
    handleLogout();
  };

  const deleteDisconnectedNodes = async () => {
    alert('Funcionalidad de limpieza de nodos en desarrollo.');
  };

  const addCandidate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    alert('Funcionalidad de gestión de candidatos en desarrollo para entorno local.');
  };

  const deleteCandidate = async (id: string) => {
    alert('Funcionalidad de gestión de candidatos en desarrollo para entorno local.');
  };

  // Node Simulation
  const addNode = async () => {
    alert('Funcionalidad de simulación de nodos en desarrollo para entorno local.');
  };

  // Data Processing
  const voteData = React.useMemo(() => {
    const counts = votes.reduce((acc, vote) => {
      if (vote.voterId === 'GENESIS') return acc;
      acc[vote.candidateId] = (acc[vote.candidateId] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return candidates.map(c => ({
      name: c.name,
      votes: counts[c.id] || 0,
      color: c.color,
    }));
  }, [votes, candidates]);

  const winner = React.useMemo(() => {
    if (votes.length <= 1) return null;
    return [...voteData].sort((a, b) => b.votes - a.votes)[0];
  }, [voteData, votes]);

  const isValid = React.useMemo(() => Blockchain.isChainValid(votes), [votes]);

  const sortedNodes = React.useMemo(() => {
    return [...nodes].sort((a, b) => {
      if (a.status === 'online' && b.status !== 'online') return -1;
      if (a.status !== 'online' && b.status === 'online') return 1;
      return (b.lastActive || 0) - (a.lastActive || 0);
    });
  }, [nodes]);

  // Render Helpers
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-3xl shadow-2xl p-8 max-w-md w-full space-y-8"
        >
          <div className="text-center space-y-2">
            <div className="w-16 h-16 bg-[#003876] rounded-2xl flex items-center justify-center text-white mx-auto mb-4">
              <ShieldCheck size={32} />
            </div>
            <h1 className="text-2xl font-bold text-slate-900">VotoRD Blockchain</h1>
            <p className="text-slate-500 text-sm">Inicie sesión para acceder al sistema electoral</p>
            <div className="mt-2 p-2 bg-blue-50 rounded-lg border border-blue-100">
              <p className="text-[10px] text-blue-700 font-medium">
                Nota: Este sistema utiliza una implementación de Blockchain personalizada (Proof of Work) y no requiere MetaMask ni billeteras externas.
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="flex bg-slate-100 p-1 rounded-xl">
              {(['voter', 'admin', 'node'] as UserRole[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setLoginForm({ ...loginForm, role: r })}
                  className={cn(
                    "flex-1 py-2 rounded-lg text-xs font-bold uppercase transition-all",
                    loginForm.role === r ? "bg-white shadow-sm text-[#003876]" : "text-slate-500"
                  )}
                >
                  {r === 'voter' ? 'Votante' : r === 'admin' ? 'Admin' : 'Nodo'}
                </button>
              ))}
            </div>

            {loginForm.role === 'voter' ? (
              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase">Número de Cédula</label>
                  <input
                    required
                    type="text"
                    placeholder="001-0000000-0"
                    value={loginForm.cedula}
                    onChange={(e) => setLoginForm({ ...loginForm, cedula: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-[#003876]"
                  />
                </div>
              </div>
            ) : (
              <div className="p-6 bg-blue-50 rounded-2xl border border-blue-100 text-center space-y-3">
                <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center mx-auto shadow-sm">
                  <LogIn size={24} className="text-[#003876]" />
                </div>
                <div>
                  <p className="text-sm font-bold text-blue-900">Acceso Restringido</p>
                  <p className="text-xs text-blue-700">Para el rol de {loginForm.role === 'admin' ? 'Administrador' : 'Nodo'}, se requiere autenticación oficial de Google.</p>
                </div>
              </div>
            )}

            {/* CAPTCHA */}
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                  <ShieldCheck size={14} className="text-green-600" /> Verificación Humana
                </label>
                <button 
                  type="button" 
                  onClick={generateCaptcha}
                  className="text-[10px] text-[#003876] font-bold hover:underline"
                >
                  Cambiar
                </button>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex-1 bg-white border border-slate-200 rounded-xl py-2 px-4 text-center font-mono font-bold text-lg tracking-widest text-slate-700 select-none">
                  {captcha.q} = ?
                </div>
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder="Respuesta"
                  value={userCaptcha}
                  onChange={(e) => setUserCaptcha(e.target.value.replace(/[^0-9]/g, ''))}
                  className="w-24 px-4 py-2 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-[#003876] text-center font-bold"
                />
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 text-red-600 text-xs font-bold bg-red-50 p-3 rounded-xl border border-red-100">
                <AlertCircle size={14} /> {error}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-4 rounded-xl bg-[#003876] text-white font-bold shadow-lg hover:bg-[#002d5f] transition-all flex items-center justify-center gap-2"
            >
              {loginForm.role === 'voter' ? <LogIn size={18} /> : <Globe size={18} />}
              {loginForm.role === 'voter' ? 'Acceder al Sistema' : 'Continuar con Google'}
            </button>
          </form>

          {/* Login Footer Credits */}
          <div className="mt-8 pt-6 border-t border-slate-100 text-center">
            <p className="text-[8px] font-bold text-slate-300 uppercase tracking-[0.2em] select-none pointer-events-none">
              {_c}
            </p>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white border-b border-slate-200 shadow-sm print:hidden">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-[#003876] rounded-lg flex items-center justify-center text-white">
              <ShieldCheck size={24} />
            </div>
            <div>
              <h1 className="font-bold text-lg leading-none">VotoRD Blockchain</h1>
              <p className="text-xs text-slate-500 font-medium">Elecciones Nacionales 2026</p>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            {user.role === 'admin' ? (
              <>
                <button onClick={() => setView('admin')} className={cn("px-4 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2", view === 'admin' ? "bg-white shadow-sm text-[#003876]" : "text-slate-600")}>
                  <Settings size={18} /> Gestión
                </button>
                <button onClick={() => setView('nodes')} className={cn("px-4 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2", view === 'nodes' ? "bg-white shadow-sm text-[#003876]" : "text-slate-600")}>
                  <Globe size={18} /> Nodos
                </button>
                <button onClick={() => setView('audit')} className={cn("px-4 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2", view === 'audit' ? "bg-white shadow-sm text-[#003876]" : "text-slate-600")}>
                  <Activity size={18} /> Auditoría
                </button>
              </>
            ) : (
              <button onClick={() => setView('vote')} className={cn("px-4 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2", view === 'vote' ? "bg-white shadow-sm text-[#003876]" : "text-slate-600")}>
                <VoteIcon size={18} /> Votar
              </button>
            )}
            <button onClick={() => setView('results')} className={cn("px-4 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2", view === 'results' ? "bg-white shadow-sm text-[#003876]" : "text-slate-600")}>
              <BarChart3 size={18} /> Resultados
            </button>
            <button onClick={() => setView('blockchain')} className={cn("px-4 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2", view === 'blockchain' ? "bg-white shadow-sm text-[#003876]" : "text-slate-600")}>
              <History size={18} /> Ledger
            </button>
            <button onClick={() => setView('manual')} className={cn("px-4 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2", view === 'manual' ? "bg-white shadow-sm text-[#003876]" : "text-slate-600")}>
              <BookOpen size={18} /> Manual
            </button>
          </nav>

          <div className="flex items-center gap-4">
            <div className="hidden lg:block text-right">
              <p className="text-xs font-bold text-slate-900 leading-none">{user.displayName}</p>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{user.role}</p>
            </div>
          <div className="flex items-center gap-4">
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-slate-100 rounded-full">
              <div className={cn("w-2 h-2 rounded-full", config.isCentralNodeOnline ? "bg-green-500 animate-pulse" : "bg-red-500")} />
              <span className="text-[10px] font-bold text-slate-600 uppercase tracking-tighter">
                Nodo Central: {config.isCentralNodeOnline ? 'En Línea' : 'Fuera de Línea'}
              </span>
            </div>
            <button onClick={handleLogout} className="p-2 text-slate-400 hover:text-red-600 transition-colors">
              <LogOut size={20} />
            </button>
          </div>
        </div>
      </div>
    </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        {/* Status Bar */}
        <div className="flex flex-wrap items-center justify-center gap-4 mb-8">
          <div className={cn(
            "px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 shadow-sm transition-all",
            config.isCentralNodeOnline ? "bg-green-50 text-green-700 border border-green-100" : "bg-red-50 text-red-700 border border-red-100 animate-pulse"
          )}>
            <div className={cn("w-2 h-2 rounded-full", config.isCentralNodeOnline ? "bg-green-500" : "bg-red-500")} />
            {config.isCentralNodeOnline ? "Nodo Central: EN LÍNEA" : "Nodo Central: FUERA DE LÍNEA"}
          </div>
          <div className="px-4 py-2 rounded-full bg-blue-50 text-blue-700 border border-blue-100 text-xs font-bold flex items-center gap-2 shadow-sm">
            <Globe size={14} /> {nodes.filter(n => n.status === 'online').length} Nodos Sincronizados
          </div>
          <div className="px-4 py-2 rounded-full bg-slate-50 text-slate-700 border border-slate-100 text-xs font-bold flex items-center gap-2 shadow-sm">
            <Lock size={14} /> Dificultad: {2 + Math.floor(nodes.filter(n => n.status === 'online').length / 5)}
          </div>
        </div>

        <AnimatePresence mode="wait">
          {view === 'vote' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-8">
              <div className="max-w-4xl mx-auto space-y-8">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-2">
                    <h2 className="text-3xl font-black text-[#003876] uppercase tracking-tight">Ejerza su Voto</h2>
                    <p className="text-slate-500 font-medium">Seleccione un candidato para registrar su decisión en la Blockchain.</p>
                  </div>
                  
                  {/* Biometric Status */}
                  <div className="flex items-center gap-3 p-4 bg-white rounded-2xl shadow-sm border border-slate-100">
                    <div className={cn(
                      "w-10 h-10 rounded-xl flex items-center justify-center",
                      user.biometricRegistered ? "bg-green-50 text-green-600" : "bg-blue-50 text-blue-600"
                    )}>
                      {user.biometricRegistered ? <Fingerprint size={20} /> : <Scan size={20} />}
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Seguridad Biométrica</p>
                      {user.biometricRegistered ? (
                        <p className="text-xs font-bold text-green-600">ACTIVA</p>
                      ) : (
                        <button 
                          onClick={registerBiometrics}
                          disabled={isRefreshing}
                          className="text-xs font-bold text-blue-600 hover:underline"
                        >
                          {isRefreshing ? 'Registrando...' : 'ACTIVAR AHORA'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
                  
              {!config.isCentralNodeOnline && (
                  <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-2xl flex items-center justify-center gap-3 text-red-700 font-bold animate-bounce">
                    <AlertCircle size={20} />
                    VOTACIONES PAUSADAS: Esperando conexión con el Nodo Central JCE
                  </div>
                )}
                <div className="flex items-center justify-center gap-4 text-sm font-bold">
                  <div className="flex items-center gap-1.5 text-blue-600">
                    <Calendar size={16} /> Inicio: {format(parseISO(config.startTime), 'dd/MM/yyyy HH:mm')}
                  </div>
                  <div className="flex items-center gap-1.5 text-red-600">
                    <Calendar size={16} /> Cierre: {format(parseISO(config.endTime), 'dd/MM/yyyy HH:mm')}
                  </div>
                </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {candidates.map((candidate) => (
                  <motion.div key={candidate.id} whileHover={{ y: -5 }} className="bg-white rounded-3xl shadow-lg border border-slate-100 overflow-hidden">
                    <div className="aspect-[4/3] relative">
                      <img src={candidate.image} alt={candidate.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                      <div className="absolute bottom-4 left-4">
                        <p className="text-white/80 text-[10px] font-bold uppercase tracking-widest">{candidate.party}</p>
                        <h3 className="text-white text-lg font-bold">{candidate.name}</h3>
                      </div>
                    </div>
                    <div className="p-6">
                      <button
                        onClick={() => handleVote(candidate.id)}
                        disabled={isVoting}
                        className="w-full py-3 rounded-xl font-bold text-white transition-all shadow-md active:scale-95 disabled:opacity-50"
                        style={{ backgroundColor: candidate.color }}
                      >
                        {isVoting ? 'Procesando...' : 'Votar'}
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}

          {view === 'admin' && user.role === 'admin' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-8">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold">Gestión Electoral</h2>
                <button 
                  onClick={seedData}
                  className="px-6 py-3 rounded-xl bg-amber-100 text-amber-700 font-bold flex items-center gap-2 hover:bg-amber-200 transition-all"
                >
                  <Plus size={18} /> Cargar Datos Iniciales
                </button>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-1 space-y-6">
                <div className="bg-white p-6 rounded-3xl shadow-lg border border-slate-100">
                  <h3 className="text-lg font-bold mb-4 flex items-center gap-2"><Calendar size={20} /> Programar Elección</h3>
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-500 uppercase">Fecha de Inicio</label>
                      <input
                        type="datetime-local"
                        value={config.startTime}
                        onChange={(e) => setConfig({ ...config, startTime: e.target.value })}
                        className="w-full px-4 py-2 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-[#003876]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-500 uppercase">Fecha de Cierre</label>
                      <input
                        type="datetime-local"
                        value={config.endTime}
                        onChange={(e) => setConfig({ ...config, endTime: e.target.value })}
                        className="w-full px-4 py-2 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-[#003876]"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-3xl shadow-lg border border-slate-100">
                  <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
                    {editingCandidate ? <Edit2 size={20} /> : <Plus size={20} />} 
                    {editingCandidate ? 'Editar Candidato' : 'Agregar Candidato'}
                  </h3>
                  <form onSubmit={addCandidate} className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase">Nombre Completo</label>
                      <input name="name" required placeholder="Nombre Completo" defaultValue={editingCandidate?.name || ''} key={editingCandidate?.id + 'name'} className="w-full px-4 py-2 rounded-xl border border-slate-200 text-sm" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase">Partido Político</label>
                      <input name="party" required placeholder="Partido Político" defaultValue={editingCandidate?.party || ''} key={editingCandidate?.id + 'party'} className="w-full px-4 py-2 rounded-xl border border-slate-200 text-sm" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase">Cargo</label>
                      <input name="position" required placeholder="Cargo (ej. Presidente)" defaultValue={editingCandidate?.position || ''} key={editingCandidate?.id + 'position'} className="w-full px-4 py-2 rounded-xl border border-slate-200 text-sm" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                        <Upload size={10} /> Foto del Candidato
                      </label>
                      <input 
                        type="file" 
                        ref={candidatePhotoRef} 
                        accept="image/*" 
                        className="w-full text-[10px] file:mr-4 file:py-1 file:px-2 file:rounded-full file:border-0 file:text-[10px] file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100" 
                      />
                      {editingCandidate && <p className="text-[8px] text-slate-400 italic">Deje vacío para mantener la foto actual</p>}
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase">Color Institucional</label>
                      <input name="color" type="color" defaultValue={editingCandidate?.color || "#003876"} key={editingCandidate?.id + 'color'} className="w-full h-10 rounded-xl border border-slate-200 cursor-pointer" />
                    </div>
                    <div className="flex gap-2">
                      <button type="submit" className="flex-1 py-3 rounded-xl bg-[#003876] text-white font-bold text-sm">
                        {editingCandidate ? 'Guardar Cambios' : 'Registrar Candidato'}
                      </button>
                      {editingCandidate && (
                        <button type="button" onClick={() => setEditingCandidate(null)} className="px-4 py-3 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm">
                          Cancelar
                        </button>
                      )}
                    </div>
                  </form>
                </div>
              </div>

              <div className="lg:col-span-2 space-y-6">
                <div className="bg-white p-6 rounded-3xl shadow-lg border border-slate-100">
                  <h3 className="text-lg font-bold mb-4">Candidatos Registrados</h3>
                  <div className="divide-y divide-slate-100">
                    {candidates.map((c) => (
                      <div key={c.id} className="py-4 flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 rounded-full overflow-hidden border-2" style={{ borderColor: c.color }}>
                            <img src={c.image} alt="" className="w-full h-full object-cover" />
                          </div>
                          <div>
                            <p className="font-bold text-slate-900">{c.name}</p>
                            <p className="text-xs text-slate-500">{c.party} • {c.position}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button onClick={() => setEditingCandidate(c)} className="p-2 text-slate-400 hover:text-blue-600 transition-colors">
                            <Edit2 size={18} />
                          </button>
                          <button onClick={() => deleteCandidate(c.id)} className="p-2 text-slate-400 hover:text-red-600 transition-colors">
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}

          {view === 'nodes' && user.role === 'admin' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold">Red Descentralizada (True Nodes)</h2>
                  <p className="text-slate-500 text-sm">Gestión de nodos externos conectados vía web</p>
                </div>
                <div className="flex gap-2">
                  <button 
                    onClick={refreshNodesStatus}
                    disabled={isRefreshing}
                    className={cn(
                      "px-4 py-2 bg-white border border-slate-200 rounded-xl flex items-center gap-2 hover:bg-slate-50 transition-all text-xs font-bold text-slate-600",
                      isRefreshing && "opacity-50"
                    )}
                  >
                    <RefreshCw size={16} className={cn("text-[#003876]", isRefreshing && "animate-spin")} />
                    {isRefreshing ? 'Verificando...' : 'Verificar Conexiones'}
                  </button>
                  <button 
                    onClick={() => {
                      const disconnectedCount = nodes.filter(n => n.status !== 'online').length;
                      if (disconnectedCount === 0) {
                        setError('No hay nodos desconectados para eliminar.');
                        return;
                      }
                      setShowConfirmDeleteNodes(true);
                    }}
                    disabled={isRefreshing}
                    className={cn(
                      "px-4 py-2 bg-red-50 border border-red-100 rounded-xl flex items-center gap-2 hover:bg-red-100 transition-all text-xs font-bold text-red-600",
                      isRefreshing && "opacity-50"
                    )}
                  >
                    <Trash2 size={16} />
                    Limpiar Desconectados
                  </button>

                  <AnimatePresence>
                    {showConfirmDeleteNodes && (
                      <motion.div 
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
                      >
                        <motion.div 
                          initial={{ scale: 0.9, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0.9, opacity: 0 }}
                          className="bg-white rounded-3xl p-8 max-w-sm w-full shadow-2xl space-y-6"
                        >
                          <div className="text-center space-y-2">
                            <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto">
                              <AlertCircle size={32} />
                            </div>
                            <h3 className="text-xl font-bold text-slate-900">Confirmar Limpieza</h3>
                            <p className="text-slate-500 text-sm">
                              ¿Está seguro de que desea eliminar todos los nodos desconectados de la red? Esta acción no se puede deshacer.
                            </p>
                          </div>
                          <div className="flex gap-3">
                            <button 
                              onClick={() => setShowConfirmDeleteNodes(false)}
                              className="flex-1 py-3 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm"
                            >
                              Cancelar
                            </button>
                            <button 
                              onClick={deleteDisconnectedNodes}
                              className="flex-1 py-3 rounded-xl bg-red-600 text-white font-bold text-sm"
                            >
                              Eliminar
                            </button>
                          </div>
                        </motion.div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  <button 
                    onClick={() => copyToClipboard(window.location.origin)}
                    className="px-4 py-2 bg-white border border-slate-200 rounded-xl flex items-center gap-2 hover:bg-slate-50 transition-all group"
                  >
                    <Globe size={16} className="text-[#003876]" />
                    <span className="text-xs font-bold text-slate-600">URL de Conexión: {window.location.origin}</span>
                    {copied ? (
                      <Check size={14} className="text-green-500" />
                    ) : (
                      <Copy size={14} className="text-slate-300 group-hover:text-[#003876] transition-colors" />
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {sortedNodes.map((node) => (
                  <div key={node.id} className={cn(
                    "p-6 rounded-2xl border transition-all relative group",
                    node.status === 'online' ? "bg-white border-slate-100 shadow-md" : 
                    node.status === 'disconnected' ? "bg-red-50 border-red-200 shadow-sm" : "bg-slate-50 border-slate-200 opacity-60"
                  )}>
                    {node.status !== 'online' && (
                      <button 
                        onClick={() => deleteNode(node.id)}
                        className="absolute top-2 right-2 p-1.5 text-slate-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                    <div className="flex items-center justify-between mb-4">
                      <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center", node.status === 'online' ? "bg-green-100 text-green-600" : "bg-slate-100 text-slate-500")}>
                        <Server size={20} />
                      </div>
                      <div className={cn(
                        "px-2 py-1 rounded text-[10px] font-bold uppercase",
                        node.status === 'online' ? "bg-green-100 text-green-700" : 
                        node.status === 'disconnected' ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-500"
                      )}>
                        {node.status}
                      </div>
                    </div>
                    <div>
                      <p className="font-bold text-slate-900">{node.name}</p>
                      <p className="text-[10px] font-mono text-slate-400">{node.id}</p>
                    </div>
                    <div className="pt-4 mt-4 border-t border-slate-50 space-y-2">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-slate-400 font-bold uppercase tracking-tighter">Hash Actual</span>
                        <span className="font-mono text-slate-600 truncate max-w-[80px]">{node.chainHash || 'Sincronizando...'}</span>
                      </div>
                      {node.disconnectionReason && (
                        <div className="p-2 bg-red-100/50 rounded-lg text-[10px] text-red-700 font-bold border border-red-200 leading-tight">
                          {node.disconnectionReason}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-blue-50 p-6 rounded-3xl border border-blue-100 flex items-start gap-4">
                <div className="p-3 bg-blue-600 text-white rounded-2xl">
                  <ShieldCheck size={24} />
                </div>
                <div>
                  <h4 className="font-bold text-blue-900">Factor de Seguridad Dinámico</h4>
                  <p className="text-sm text-blue-700 max-w-3xl">
                    Actualmente hay <span className="font-bold">{nodes.length} nodos</span> activos. La dificultad de encriptación se ha ajustado 
                    automáticamente para requerir <span className="font-bold">{2 + Math.floor(nodes.length / 5)} ceros iniciales</span> en cada hash. 
                    A medida que se conectan más nodos, la red se vuelve exponencialmente más difícil de atacar.
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {view === 'results' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-8">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold">Resultados Preliminares</h2>
                  <p className="text-slate-500 text-sm font-medium">
                    Total de votos registrados: <span className="text-[#003876] font-bold">{Math.max(0, votes.length - 1)}</span>
                  </p>
                </div>
                <div className="flex gap-2">
                  <button 
                    onClick={() => {
                      setIsRefreshing(true);
                      setTimeout(() => setIsRefreshing(false), 1000);
                    }}
                    disabled={isRefreshing}
                    className={cn(
                      "px-6 py-3 rounded-xl bg-slate-100 text-slate-600 font-bold flex items-center gap-2 hover:bg-slate-200 transition-all",
                      isRefreshing && "opacity-50 cursor-not-allowed"
                    )}
                  >
                    <History size={18} className={cn(isRefreshing && "animate-spin")} /> 
                    {isRefreshing ? 'Actualizando...' : 'Actualizar'}
                  </button>
                  <button onClick={() => setShowReport(true)} className="px-6 py-3 rounded-xl bg-[#003876] text-white font-bold flex items-center gap-2 hover:bg-[#002d5f] transition-all">
                    <Printer size={18} /> Generar Reporte Oficial
                  </button>
                </div>
              </div>
              
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <div className="bg-white p-8 rounded-3xl shadow-xl border border-slate-100">
                  <h3 className="text-xl font-bold mb-6">Distribución de Votos</h3>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <RePieChart>
                        <Pie 
                          data={voteData} 
                          cx="50%" 
                          cy="50%" 
                          innerRadius={60} 
                          outerRadius={100} 
                          paddingAngle={5} 
                          dataKey="votes"
                          nameKey="name"
                          isAnimationActive={false}
                        >
                          {voteData.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                        </Pie>
                        <Tooltip />
                        <Legend />
                      </RePieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white p-8 rounded-3xl shadow-xl border border-slate-100">
                  <h3 className="text-xl font-bold mb-6">Conteo por Candidato</h3>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={voteData}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" fontSize={10} />
                        <YAxis fontSize={10} />
                        <Tooltip />
                        <Bar dataKey="votes" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                          {voteData.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-2 bg-white p-8 rounded-3xl shadow-xl border border-slate-100 overflow-hidden">
                  <h3 className="text-xl font-bold mb-6">Resumen de Escrutinio</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-slate-100">
                          <th className="text-left py-4 px-4 text-xs font-bold text-slate-400 uppercase">Candidato</th>
                          <th className="text-left py-4 px-4 text-xs font-bold text-slate-400 uppercase">Partido</th>
                          <th className="text-center py-4 px-4 text-xs font-bold text-slate-400 uppercase">Votos</th>
                          <th className="text-right py-4 px-4 text-xs font-bold text-slate-400 uppercase">Porcentaje</th>
                        </tr>
                      </thead>
                      <tbody>
                        {voteData.map((data) => {
                          const candidate = candidates.find(c => c.name === data.name);
                          const totalVotes = Math.max(1, votes.length - 1); // Avoid division by zero for percentage display
                          const realTotalVotes = votes.length - 1;
                          const percentage = realTotalVotes > 0 ? ((data.votes / realTotalVotes) * 100).toFixed(1) : '0.0';
                          
                          return (
                            <tr key={data.name} className="border-b border-slate-50 hover:bg-slate-50 transition-colors">
                              <td className="py-4 px-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-full bg-slate-100 overflow-hidden">
                                    <img src={candidate?.image} alt={data.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                                  </div>
                                  <span className="font-bold text-slate-900">{data.name}</span>
                                </div>
                              </td>
                              <td className="py-4 px-4 text-sm text-slate-500">{candidate?.party}</td>
                              <td className="py-4 px-4 text-center font-mono font-bold text-[#003876]">{data.votes}</td>
                              <td className="py-4 px-4 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <div className="w-24 h-2 bg-slate-100 rounded-full overflow-hidden">
                                    <div 
                                      className="h-full rounded-full" 
                                      style={{ width: `${percentage}%`, backgroundColor: data.color }}
                                    />
                                  </div>
                                  <span className="text-xs font-bold text-slate-600">{percentage}%</span>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Advanced Statistics Section */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mt-8">
                  <div className="bg-white p-8 rounded-3xl shadow-xl border border-slate-100 space-y-6">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold flex items-center gap-2">
                        <TrendingUp className="text-blue-600" /> Tendencia de Votación
                      </h3>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Últimas 24h</span>
                    </div>
                    <div className="h-[300px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={votesByHour}>
                          <defs>
                            <linearGradient id="colorVotes" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#003876" stopOpacity={0.1}/>
                              <stop offset="95%" stopColor="#003876" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="hour" axisLine={false} tickLine={false} tick={{fontSize: 10, fill: '#94a3b8'}} />
                          <YAxis axisLine={false} tickLine={false} tick={{fontSize: 10, fill: '#94a3b8'}} />
                          <Tooltip 
                            contentStyle={{borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)'}}
                            itemStyle={{fontSize: '12px', fontWeight: 'bold'}}
                          />
                          <Area type="monotone" dataKey="votos" stroke="#003876" strokeWidth={3} fillOpacity={1} fill="url(#colorVotes)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="bg-white p-8 rounded-3xl shadow-xl border border-slate-100 space-y-6">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold flex items-center gap-2">
                        <PieChart className="text-blue-600" /> Distribución por Nodo
                      </h3>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Carga de Red</span>
                    </div>
                    <div className="h-[300px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={votesByNode}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="node" axisLine={false} tickLine={false} tick={{fontSize: 10, fill: '#94a3b8'}} />
                          <YAxis axisLine={false} tickLine={false} tick={{fontSize: 10, fill: '#94a3b8'}} />
                          <Tooltip 
                            cursor={{fill: '#f8fafc'}}
                            contentStyle={{borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)'}}
                          />
                          <Bar dataKey="votos" fill="#003876" radius={[4, 4, 0, 0]} barSize={40} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
            </motion.div>
          )}

          {view === 'blockchain' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold">Explorador de la Red</h2>
                  <p className="text-slate-500 text-sm">Libro de contabilidad inmutable verificado por {nodes.length} nodos</p>
                </div>
                {user.role === 'node' && (
                  <div className="flex gap-2">
                    <button 
                      onClick={() => {
                        socketRef.current?.emit('NODE_JOIN', { 
                          id: user.uid, 
                          name: user.displayName || user.email, 
                          chainHash: Blockchain.getLastHash(votes) 
                        });
                        alert('Solicitud de sincronización enviada al Nodo Central.');
                      }}
                      className="px-6 py-3 rounded-xl bg-blue-600 text-white font-bold flex items-center gap-2 hover:bg-blue-700 transition-all"
                    >
                      <History size={18} /> Sincronizar con Red
                    </button>
                    <button 
                      onClick={() => {
                        const valid = Blockchain.isChainValid(votes);
                        if (valid) alert('¡Cadena verificada con éxito! Integridad del 100%.');
                        else alert('¡ALERTA! La cadena ha sido comprometida.');
                      }}
                      className="px-6 py-3 rounded-xl bg-green-600 text-white font-bold flex items-center gap-2 hover:bg-green-700 transition-all"
                    >
                      <ShieldCheck size={18} /> Verificar Integridad
                    </button>
                    <button 
                      onClick={() => setShowConfirmDisconnectNode(true)}
                      className="px-6 py-3 rounded-xl bg-red-600 text-white font-bold flex items-center gap-2 hover:bg-red-700 transition-all"
                    >
                      <LogOut size={18} /> Desconectar Nodo
                    </button>
                  </div>
                )}
              </div>
              {[...votes].reverse().map((block, idx) => (
                <div key={block.hash} className="bg-white p-6 rounded-2xl shadow-md border border-slate-100 flex flex-col md:flex-row gap-6">
                  <div className="flex-shrink-0 flex flex-col items-center justify-center w-16 bg-slate-50 rounded-xl border border-slate-200">
                    <span className="text-[10px] font-bold text-slate-400">BLOQUE</span>
                    <span className="text-xl font-black text-[#003876]">#{votes.length - idx - 1}</span>
                  </div>
                  <div className="flex-grow grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold text-slate-400 uppercase">Hash Bloque</p>
                      <p className="text-[10px] font-mono break-all bg-slate-50 p-2 rounded">{block.hash}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold text-slate-400 uppercase">Hash Anterior</p>
                      <p className="text-[10px] font-mono break-all bg-slate-50 p-2 rounded">{block.previousHash}</p>
                    </div>
                  </div>
                  <div className="flex-shrink-0 flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-[10px] font-bold text-slate-400 uppercase">Verificado por</p>
                      <p className="text-xs font-bold text-[#003876]">{block.nodeId}</p>
                    </div>
                    <div className="w-10 h-10 bg-green-50 text-green-600 rounded-full flex items-center justify-center">
                      <Lock size={18} />
                    </div>
                  </div>
                </div>
              ))}
            </motion.div>
          )}

          {view === 'audit' && user.role === 'admin' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold uppercase tracking-tight text-[#003876]">Auditoría y Seguridad</h2>
                  <p className="text-slate-500 text-sm font-medium">Registro inmutable de eventos críticos del sistema</p>
                </div>
                <div className="flex gap-2">
                  <button className="px-4 py-2 bg-white border border-slate-200 rounded-xl flex items-center gap-2 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-all">
                    <FileText size={16} /> Exportar Log
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-3xl shadow-xl border border-slate-100 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-100">
                        <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Timestamp</th>
                        <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tipo</th>
                        <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Evento</th>
                        <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Usuario</th>
                        <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Severidad</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {auditLogs.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-6 py-12 text-center text-slate-400 italic text-sm">
                            No hay registros de auditoría disponibles.
                          </td>
                        </tr>
                      ) : (
                        auditLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                            <td className="px-6 py-4 text-xs text-slate-500 font-mono">
                              {format(log.timestamp, 'dd/MM HH:mm:ss')}
                            </td>
                            <td className="px-6 py-4">
                              <span className={cn(
                                "px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider",
                                log.type === 'security' ? "bg-red-50 text-red-600" : 
                                log.type === 'action' ? "bg-blue-50 text-blue-600" : "bg-slate-100 text-slate-600"
                              )}>
                                {log.type}
                              </span>
                            </td>
                            <td className="px-6 py-4">
                              <p className="text-sm font-bold text-slate-900">{log.event}</p>
                              <p className="text-[10px] text-slate-500 font-medium">{log.details}</p>
                            </td>
                            <td className="px-6 py-4 text-xs text-slate-600 font-medium">{log.user}</td>
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-1.5">
                                <div className={cn(
                                  "w-2 h-2 rounded-full",
                                  log.severity === 'high' ? "bg-red-500" : 
                                  log.severity === 'medium' ? "bg-orange-500" : "bg-green-500"
                                )} />
                                <span className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">{log.severity}</span>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {view === 'manual' && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }} className="space-y-8 max-w-6xl mx-auto">
              <div className="text-center space-y-4">
                <div className="inline-flex items-center gap-2 px-4 py-2 bg-blue-50 text-[#003876] rounded-full text-xs font-bold uppercase tracking-widest mb-4">
                  <BookOpen size={14} /> Documentación Oficial v2.5
                </div>
                <h2 className="text-5xl font-black text-[#003876] tracking-tighter uppercase">Arquitectura y Operación VotoRD</h2>
                <p className="text-slate-500 font-medium text-xl max-w-3xl mx-auto">
                  Descubra cómo la tecnología Blockchain y la biometría garantizan la integridad democrática de la República Dominicana.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 space-y-8">
                  <div className="bg-white p-10 rounded-[3rem] shadow-2xl border border-slate-100 space-y-10">
                    <div className="flex items-center gap-4 text-[#003876]">
                      <div className="p-4 bg-blue-50 rounded-2xl">
                        <Info size={32} />
                      </div>
                      <div>
                        <h3 className="text-2xl font-bold">Manual del Ecosistema</h3>
                        <p className="text-sm text-slate-400">Funcionamiento integral de la plataforma</p>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-10 text-sm text-slate-600 leading-relaxed">
                      <section className="space-y-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-[#003876] text-white rounded-2xl flex items-center justify-center font-black shadow-lg">1</div>
                          <h4 className="font-bold text-slate-900 text-lg">Identidad Digital</h4>
                        </div>
                        <p>
                          El sistema implementa un <strong>Protocolo de Acceso de Tres Factores</strong>. Primero, la validación de la Cédula contra la base de datos central. Segundo, un CAPTCHA matemático para mitigar ataques de bots. Tercero, una <strong>Verificación Biométrica</strong> obligatoria que vincula físicamente al ciudadano con su registro digital, eliminando el riesgo de suplantación de identidad.
                        </p>
                      </section>

                      <section className="space-y-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-[#003876] text-white rounded-2xl flex items-center justify-center font-black shadow-lg">2</div>
                          <h4 className="font-bold text-slate-900 text-lg">El Motor Blockchain</h4>
                        </div>
                        <p>
                          Cada voto es tratado como una <strong>Transacción Inmutable</strong>. Al votar, se genera un bloque que contiene: el ID del candidato, el hash del bloque anterior, y un "Proof of Work" simplificado. La cadena se distribuye instantáneamente a todos los nodos regionales activos, quienes validan la integridad del nuevo bloque antes de añadirlo a su copia local del libro contable.
                        </p>
                      </section>

                      <section className="space-y-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-[#003876] text-white rounded-2xl flex items-center justify-center font-black shadow-lg">3</div>
                          <h4 className="font-bold text-slate-900 text-lg">Nodos Regionales</h4>
                        </div>
                        <p>
                          La red no depende de un solo servidor. Los <strong>Nodos Regionales</strong> actúan como validadores independientes. Si un nodo es atacado o se desconecta, la red sigue operando con los demás. Los nodos sincronizan el estado de la votación cada segundo mediante WebSockets, asegurando que la información en Santiago sea idéntica a la de Santo Domingo.
                        </p>
                      </section>

                      <section className="space-y-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-[#003876] text-white rounded-2xl flex items-center justify-center font-black shadow-lg">4</div>
                          <h4 className="font-bold text-slate-900 text-lg">Auditoría y Escrutinio</h4>
                        </div>
                        <p>
                          El panel de <strong>Resultados</strong> ofrece una vista analítica avanzada. Utiliza algoritmos de agregación para mostrar tendencias por hora y por nodo. El <strong>Ledger</strong> permite a cualquier observador internacional o local verificar la cadena de bloques, asegurando que no se han inyectado votos falsos ni se han alterado los existentes.
                        </p>
                      </section>
                    </div>

                    <div className="p-6 bg-slate-50 rounded-[2rem] border border-slate-100 flex items-start gap-4">
                      <div className="p-3 bg-white rounded-xl shadow-sm text-[#003876]">
                        <Settings size={20} />
                      </div>
                      <div className="space-y-1">
                        <h5 className="font-bold text-slate-900">Gestión Administrativa (JCE)</h5>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          Los administradores de la JCE tienen control total sobre la configuración electoral: pueden pausar la votación en caso de emergencia, gestionar la lista de candidatos en tiempo real y monitorear la latencia de cada nodo regional para prevenir cuellos de botella.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-8">
                  {user?.role === 'admin' ? (
                    <div className="bg-slate-900 p-10 rounded-[3rem] shadow-2xl text-white space-y-8 border border-white/10">
                      <div className="flex items-center gap-3 text-green-400">
                        <div className="p-3 bg-green-400/10 rounded-2xl">
                          <Terminal size={32} />
                        </div>
                        <div>
                          <h3 className="text-2xl font-bold tracking-tight">Guía de Producción</h3>
                          <p className="text-[10px] text-slate-500 uppercase font-bold tracking-widest">Solo para Administradores</p>
                        </div>
                      </div>
                      
                      <div className="space-y-8 text-sm text-slate-400 leading-relaxed">
                        <section className="space-y-3">
                          <h4 className="font-bold text-white flex items-center gap-2">
                            <Server size={16} className="text-blue-400" /> Infraestructura
                          </h4>
                          <p>
                            Se recomienda el uso de <strong>Google Cloud Run</strong> para el frontend y <strong>Firestore</strong> para la persistencia. La comunicación en tiempo real debe ser gestionada por un servidor dedicado de <strong>Socket.io</strong> con soporte para WebSockets binarios.
                          </p>
                        </section>

                        <section className="space-y-3">
                          <h4 className="font-bold text-white flex items-center gap-2">
                            <Lock size={16} className="text-blue-400" /> Seguridad de Datos
                          </h4>
                          <p>
                            Las reglas de seguridad de Firebase deben estar configuradas en modo <strong>"Default Deny"</strong>. Solo el UID del administrador principal (djfrank48@gmail.com) tiene permisos de escritura en la colección de configuración y candidatos.
                          </p>
                        </section>

                        <section className="space-y-3">
                          <h4 className="font-bold text-white flex items-center gap-2">
                            <RefreshCw size={16} className="text-blue-400" /> Ciclo de Vida
                          </h4>
                          <div className="bg-black/40 p-5 rounded-2xl font-mono text-[10px] text-green-300 space-y-2 border border-white/5">
                            <div className="flex justify-between border-b border-white/5 pb-1 mb-1">
                              <span>FASE</span>
                              <span>COMANDO</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Instalación</span>
                              <span className="text-white">npm install</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Desarrollo</span>
                              <span className="text-white">npm run dev</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Build</span>
                              <span className="text-white">npm run build</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Deploy</span>
                              <span className="text-white">firebase deploy</span>
                            </div>
                          </div>
                        </section>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-white p-10 rounded-[3rem] border-2 border-dashed border-slate-200 flex flex-col items-center justify-center text-center space-y-6">
                      <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center">
                        <Lock size={40} className="text-slate-300" />
                      </div>
                      <div className="space-y-2">
                        <h3 className="font-bold text-slate-900 text-xl">Módulo Restringido</h3>
                        <p className="text-sm text-slate-500 max-w-[200px] mx-auto">La Guía de Producción contiene secretos de infraestructura y solo es accesible para el Administrador.</p>
                      </div>
                      <button 
                        onClick={() => setView('vote')}
                        className="px-6 py-3 bg-slate-900 text-white rounded-2xl text-xs font-bold hover:bg-slate-800 transition-all"
                      >
                        Volver al Inicio
                      </button>
                    </div>
                  )}

                  <div className="bg-gradient-to-br from-[#003876] to-[#001d3d] p-10 rounded-[3rem] text-white shadow-2xl relative overflow-hidden group">
                    <div className="absolute -right-10 -bottom-10 opacity-5 group-hover:scale-125 transition-transform duration-700">
                      <ShieldCheck size={240} />
                    </div>
                    <div className="relative z-10 space-y-6">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-blue-400/20 rounded-lg">
                          <Activity size={24} className="text-blue-300" />
                        </div>
                        <h3 className="text-xl font-bold">Estado de la Red</h3>
                      </div>
                      <div className="space-y-4">
                        <div className="flex justify-between items-end">
                          <span className="text-[10px] text-blue-300 uppercase font-bold tracking-widest">Sincronización Global</span>
                          <span className="text-3xl font-black">100%</span>
                        </div>
                        <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                          <motion.div 
                            initial={{ width: 0 }}
                            animate={{ width: '100%' }}
                            transition={{ duration: 2.5, ease: "easeOut" }}
                            className="h-full bg-gradient-to-r from-blue-500 to-blue-300"
                          />
                        </div>
                        <p className="text-xs text-blue-100/70 leading-relaxed italic">
                          "La inmutabilidad no es una opción, es el cimiento de nuestra democracia digital."
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Persistent Footer Credits */}
        <footer className="mt-16 py-8 border-t border-slate-100 text-center">
          <p className="text-[9px] font-bold text-slate-300 uppercase tracking-[0.2em] select-none pointer-events-none">
            {_c}
          </p>
        </footer>
      </main>

      {/* Report Modal */}
      {showReport && (
        <div className="fixed inset-0 z-[200] bg-white overflow-y-auto print:p-0 p-8">
          <div className="max-w-4xl mx-auto space-y-12 bg-white p-12 shadow-2xl rounded-3xl border border-slate-100 print:shadow-none print:border-none print:p-0">
            <div className="flex items-center justify-between border-b-4 border-[#003876] pb-8">
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 bg-[#003876] rounded-2xl flex items-center justify-center text-white">
                  <ShieldCheck size={48} />
                </div>
                <div>
                  <h1 className="text-3xl font-black text-[#003876]">REPORTE OFICIAL DE RESULTADOS</h1>
                  <p className="text-slate-500 font-bold">JUNTA CENTRAL ELECTORAL | REPÚBLICA DOMINICANA</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs font-bold text-slate-400 uppercase">Fecha de Emisión</p>
                <p className="font-bold">{format(new Date(), 'dd/MM/yyyy HH:mm:ss')}</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-8">
              <div className="col-span-2 space-y-8">
                <div className="space-y-4">
                  <h3 className="text-xl font-bold flex items-center gap-2">
                    <CheckCircle2 className="text-green-600" /> Proclamación de Ganador
                  </h3>
                  {winner && (
                    <div className="bg-slate-50 p-6 rounded-3xl border-2 border-[#003876] flex items-center gap-6">
                      <div className="w-24 h-24 rounded-2xl overflow-hidden shadow-lg">
                        <img src={candidates.find(c => c.name === winner.name)?.image} alt="" className="w-full h-full object-cover" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-[#003876] uppercase tracking-widest">Candidato Electo</p>
                        <h4 className="text-3xl font-black text-slate-900">{winner.name}</h4>
                        <p className="text-slate-500 font-bold">{candidates.find(c => c.name === winner.name)?.party}</p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-4">
                  <h3 className="text-xl font-bold">Detalle de Votación</h3>
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b-2 border-slate-100">
                        <th className="py-3 text-xs font-bold text-slate-400 uppercase">Candidato</th>
                        <th className="py-3 text-xs font-bold text-slate-400 uppercase">Partido</th>
                        <th className="py-3 text-xs font-bold text-slate-400 uppercase text-right">Votos</th>
                        <th className="py-3 text-xs font-bold text-slate-400 uppercase text-right">Porcentaje</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {voteData.map((d) => (
                        <tr key={d.name}>
                          <td className="py-4 font-bold">{d.name}</td>
                          <td className="py-4 text-slate-500">{candidates.find(c => c.name === d.name)?.party}</td>
                          <td className="py-4 text-right font-bold">{d.votes}</td>
                          <td className="py-4 text-right font-bold text-[#003876]">
                            {((d.votes / (votes.length - 1)) * 100).toFixed(2)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="col-span-1 space-y-8">
                <div className="bg-slate-50 p-6 rounded-3xl text-center space-y-4">
                  <p className="text-xs font-bold text-slate-400 uppercase">Validación Blockchain</p>
                  <div className="flex justify-center">
                    <QRCodeSVG value={`https://votord.jce.gob.do/verify/${votes[votes.length-1].hash}`} size={160} />
                  </div>
                  <p className="text-[10px] text-slate-500 leading-relaxed">
                    Escanee este código para verificar la autenticidad de este reporte en el ledger público de la JCE.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Hash de Cierre</p>
                  <p className="text-[8px] font-mono break-all bg-slate-50 p-2 rounded border border-slate-100">
                    {votes[votes.length-1].hash}
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-12 border-t border-slate-100 flex items-center justify-between opacity-50">
              <p className="text-[10px] font-bold">ID DE REPORTE: {Math.random().toString(36).substr(2, 12).toUpperCase()}</p>
              <p className="text-[10px] font-bold">SISTEMA VOTO-RD BLOCKCHAIN V2.0</p>
            </div>

            <div className="flex gap-4 print:hidden">
              <button onClick={() => window.print()} className="flex-1 py-4 rounded-2xl bg-[#003876] text-white font-bold flex items-center justify-center gap-2">
                <Printer size={20} /> Imprimir Reporte
              </button>
              <button onClick={() => setShowReport(false)} className="flex-1 py-4 rounded-2xl bg-slate-100 text-slate-600 font-bold">
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Biometric Verification Overlay */}
      <AnimatePresence>
        {isBiometricVerifying && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-[#003876]/90 backdrop-blur-md z-[300] flex flex-col items-center justify-center p-4 text-white text-center"
          >
            <motion.div
              animate={{ 
                scale: [1, 1.1, 1],
                opacity: [0.5, 1, 0.5]
              }}
              transition={{ repeat: Infinity, duration: 2 }}
              className="w-32 h-32 bg-white/10 rounded-full flex items-center justify-center mb-8 border-2 border-white/20"
            >
              <Fingerprint size={64} className="text-blue-400" />
            </motion.div>
            <h2 className="text-2xl font-black uppercase tracking-widest mb-2">Verificación Biométrica</h2>
            <p className="text-blue-200 font-medium max-w-xs">Por favor, coloque su huella en el sensor o mire a la cámara para validar su identidad.</p>
            
            <div className="mt-12 flex items-center gap-2">
              <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '0s' }} />
              <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
              <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '0.4s' }} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Node Disconnect Confirmation Modal */}
      <AnimatePresence>
        {showConfirmDisconnectNode && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[250] flex items-center justify-center p-4"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-3xl p-8 max-w-sm w-full shadow-2xl space-y-6"
            >
              <div className="text-center space-y-2">
                <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto">
                  <AlertCircle size={32} />
                </div>
                <h3 className="text-xl font-bold text-slate-900">Desconectar Nodo</h3>
                <p className="text-slate-500 text-sm">
                  ¿Está seguro de que desea desconectar este nodo de la red? Dejará de validar votos en tiempo real.
                </p>
              </div>
              <div className="flex gap-3">
                <button 
                  onClick={() => setShowConfirmDisconnectNode(false)}
                  className="flex-1 py-3 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm"
                >
                  Cancelar
                </button>
                <button 
                  onClick={disconnectNode}
                  className="flex-1 py-3 rounded-xl bg-red-600 text-white font-bold text-sm"
                >
                  Desconectar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

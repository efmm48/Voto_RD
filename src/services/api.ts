// Servicio API para VotoRD Blockchain (Entorno Local MySQL)

const API_URL = ''; // URL relativa para que funcione tanto en local como en producción

export const apiService = {
  async login(credentials: { email?: string, password?: string, cedula?: string, role: string }) {
    const response = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials)
    });
    if (!response.ok) throw new Error('Error de autenticación');
    return response.json();
  },

  async getCandidates() {
    const response = await fetch(`${API_URL}/api/candidates`);
    if (!response.ok) throw new Error('Error al obtener candidatos');
    return response.json();
  },

  async submitVote(voteData: any, token: string) {
    const response = await fetch(`${API_URL}/api/vote`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(voteData)
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Error al emitir voto');
    }
    return response.json();
  },

  async getBlockchain() {
    const response = await fetch(`${API_URL}/api/blockchain`);
    if (!response.ok) throw new Error('Error al obtener blockchain');
    return response.json();
  },

  async getStats() {
    const response = await fetch(`${API_URL}/api/stats`);
    if (!response.ok) throw new Error('Error al obtener estadísticas');
    return response.json();
  }
};

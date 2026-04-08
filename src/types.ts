/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type UserRole = 'admin' | 'voter' | 'node';

export interface User {
  uid: string;
  email: string;
  role: UserRole;
  displayName?: string;
  cedula?: string;
  biometricRegistered?: boolean;
}

export interface AuditLog {
  id: string;
  timestamp: number;
  type: 'security' | 'action' | 'system';
  event: string;
  user: string;
  details: string;
  severity: 'low' | 'medium' | 'high';
}

export interface Candidate {
  id: string;
  name: string;
  party: string;
  position: string;
  image: string;
  color: string;
}

export interface Vote {
  voterId: string;
  candidateId: string;
  timestamp: number;
  nonce: number;
  previousHash: string;
  hash: string;
  nodeId: string;
}

export interface ElectionConfig {
  startTime: string; // ISO string
  endTime: string; // ISO string
  isConfigured: boolean;
  difficulty: number;
  isCentralNodeOnline: boolean;
  isVotingPaused: boolean;
}

export interface Node {
  id: string;
  name: string;
  status: 'online' | 'offline' | 'disconnected';
  lastActive: number;
  chainHash: string;
  isCentral?: boolean;
  disconnectionReason?: string;
}

export interface ElectionState {
  candidates: Candidate[];
  votes: Vote[];
  config: ElectionConfig;
  nodes: Node[];
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as CryptoJS from 'crypto-js';
import { Vote } from '../types';

export class Blockchain {
  static calculateHash(vote: Omit<Vote, 'hash'>): string {
    const data = JSON.stringify({
      voterId: vote.voterId,
      candidateId: vote.candidateId,
      timestamp: vote.timestamp,
      nonce: vote.nonce,
      previousHash: vote.previousHash,
      nodeId: vote.nodeId,
    });
    return CryptoJS.SHA256(data).toString();
  }

  static createGenesisBlock(): Vote {
    const genesisData = {
      voterId: 'GENESIS',
      candidateId: '0',
      timestamp: Date.now(),
      nonce: 0,
      previousHash: '0',
      nodeId: 'CENTRAL_NODE',
    };
    return {
      ...genesisData,
      hash: this.calculateHash(genesisData),
    };
  }

  static addVote(chain: Vote[], voterId: string, candidateId: string, nodeId: string, totalNodes: number): Vote {
    const previousBlock = chain.length > 0 ? chain[chain.length - 1] : this.createGenesisBlock();
    const newVoteData = {
      voterId,
      candidateId,
      timestamp: Date.now(),
      nonce: 0,
      previousHash: previousBlock.hash,
      nodeId,
    };

    // Dynamic difficulty: More nodes = more leading zeros required
    // Base difficulty is 2, increases by 1 for every 5 nodes
    const difficultyLevel = 2 + Math.floor(totalNodes / 5);
    const target = '0'.repeat(difficultyLevel);

    let hash = this.calculateHash(newVoteData);
    while (!hash.startsWith(target)) {
      newVoteData.nonce++;
      hash = this.calculateHash(newVoteData);
    }

    return {
      ...newVoteData,
      hash,
    };
  }

  static isChainValid(chain: Vote[]): boolean {
    for (let i = 1; i < chain.length; i++) {
      const currentBlock = chain[i];
      const previousBlock = chain[i - 1];

      // Verify current hash
      const { hash, ...dataWithoutHash } = currentBlock;
      if (hash !== this.calculateHash(dataWithoutHash)) {
        return false;
      }

      // Verify link to previous block
      if (currentBlock.previousHash !== previousBlock.hash) {
        return false;
      }
    }
    return true;
  }

  static getLastHash(chain: Vote[]): string {
    if (chain.length === 0) return '';
    return chain[chain.length - 1].hash;
  }
}

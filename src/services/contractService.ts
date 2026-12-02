import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  getDocs,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  Contract,
  ContractPartySnapshot,
  Proposal,
} from '../types';
import { projectService } from './projectService';
import { proposalService } from './proposalService';
import { profileService } from './profileService';
import { notificationService } from './notificationService';
import { auditService } from './auditService';
import {
  CONTRACT_TEMPLATE_METADATA,
  generateContractLegalSections,
} from './contractTemplateService';
import { getParticipantDocsByProject } from './firestoreUtils';
import { serverWorkflows } from './serverWorkflows';
import { defaultSignatureAdapter } from './esignature/AlongbyDevelopmentSignatureAdapter';

/**
 * Fast deterministic SHA-256 style fingerprint generator for browser environments
 */
async function computeDocumentFingerprint(content: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
    try {
      const msgBuffer = new TextEncoder().encode(content);
      const hashBuffer = await window.crypto.subtle.digest('SHA-256', msgBuffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
    } catch {
      // Fallback
    }
  }
  // Deterministic fallback hash
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    hash = (hash << 5) - hash + content.charCodeAt(i);
    hash |= 0;
  }
  return `sha256_${Math.abs(hash).toString(16).padStart(16, '0')}`;
}

export const contractService = {
  /**
   * Retrieve a contract by unique ID
   */
  async getContract(contractId: string): Promise<Contract | null> {
    const snap = await getDoc(doc(db, 'contracts', contractId));
    if (!snap.exists()) return null;
    return snap.data() as Contract;
  },

  /**
   * Retrieve active or most recent contract for a project
   */
  async getContractByProject(projectId: string): Promise<Contract | null> {
    const project = await projectService.getProject(projectId);
    if (!project) return null;

    if (project.currentContractId) {
      const current = await this.getContract(project.currentContractId);
      if (current) return current;
    }

    // Fallback query by projectId (participant-scoped for non-admins)
    const contracts = await getParticipantDocsByProject<Contract>('contracts', projectId);
    if (contracts.length === 0) return null;

    contracts.sort((a, b) => b.contractVersion - a.contractVersion);
    return contracts[0];
  },

  /**
   * Generate formal contract from mutually accepted proposal
   */
  async generateContractFromAcceptedProposal(
    proposalId: string,
    _actorId?: string
  ): Promise<Contract> {
    // Runs on the server (Cloud Functions). Idempotent.
    return serverWorkflows.generateContract(proposalId);
  },

  /**
   * Execute Electronic Signature by Client or Professional
   */
  async executeSignature(
    contractId: string,
    _partyRole: 'client' | 'professional',
    _actorId: string,
    signatureDetails: {
      typedSignature: string;
      acceptedTerms: boolean;
      ipAddress?: string;
      userAgent?: string;
    }
  ): Promise<Contract> {
    // Runs on the server; the signer is derived from the auth token and the IP
    // address and user agent are recorded as observed by the server.
    return serverWorkflows.signContract(contractId, signatureDetails.typedSignature, signatureDetails.acceptedTerms);
  },
};

import type { Transaction } from 'firebase-admin/firestore';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from './firebase';
import type { NotificationType, UserRole } from '../../../src/types';
import { APP_VERSION } from '../../../src/config/version';

/**
 * Append-only records written inside the same transaction as the state change,
 * so the activity timeline, notifications and audit log can never disagree with
 * the business documents.
 */

export function logActivity(
  tx: Transaction,
  params: {
    projectId: string;
    actorId: string;
    actorRole: UserRole | 'system';
    actorName: string;
    eventType: string;
    title: string;
    description?: string;
    metadata?: Record<string, unknown>;
    nowIso: string;
  }
): void {
  const ref = db.collection('projects').doc(params.projectId).collection('activityEvents').doc();
  tx.set(ref, {
    id: ref.id,
    projectId: params.projectId,
    actorId: params.actorId,
    actorRole: params.actorRole,
    actorName: params.actorName,
    eventType: params.eventType,
    title: params.title,
    description: params.description || '',
    metadata: { ...(params.metadata || {}), source: 'server' },
    createdAt: params.nowIso,
  });
}

export function notify(
  tx: Transaction,
  params: {
    userId: string;
    type: NotificationType;
    title: string;
    message: string;
    link?: string;
    metadata?: Record<string, unknown>;
    nowIso: string;
  }
): void {
  const ref = db.collection('notifications').doc();
  tx.set(ref, {
    id: ref.id,
    userId: params.userId,
    type: params.type,
    title: params.title,
    message: params.message,
    link: params.link,
    read: false,
    createdAt: params.nowIso,
    metadata: params.metadata || {},
  });
}

export function audit(
  tx: Transaction,
  params: {
    actorId: string;
    actorRole: UserRole | 'system';
    eventType: string;
    targetType: string;
    targetId: string;
    metadata?: Record<string, unknown>;
    nowIso: string;
  }
): void {
  const ref = db.collection('auditEvents').doc();
  tx.set(ref, {
    actorId: params.actorId,
    actorRole: params.actorRole,
    eventType: params.eventType,
    targetType: params.targetType,
    targetId: params.targetId,
    metadata: { ...(params.metadata || {}), source: 'server' },
    appVersion: APP_VERSION,
    timestamp: params.nowIso,
    timestampServer: FieldValue.serverTimestamp(),
  });
}

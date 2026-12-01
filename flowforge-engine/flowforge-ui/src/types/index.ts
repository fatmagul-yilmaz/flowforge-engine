export interface AuthResponse {
    token: string;
    username?: string;
    email?: string;
}

export interface WorkflowRule {
    id: number;
    name: string;
    description: string;
    eventType: string;
    conditionsJson: string;
    actionType: string;
    actionConfigJson: string;
    active: boolean;
    priority: number;
    createdAt: string;
}

export interface WorkflowInstance {
    id: number;
    workflowCode: string;
    eventId: string;
    rule?: WorkflowRule;
    currentState: 'RUNNING' | 'WAITING_FOR_APPROVAL' | 'COMPLETED' | 'REJECTED' | string;
    contextJson: string;
    startedAt: string;
    completedAt?: string | null;
}

export interface ApprovalTask {
    id: number;
    taskCode: string;
    workflowInstance: WorkflowInstance;
    title: string;
    description: string;
    assignedRole: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
    decisionBy?: string | null;
    decisionReason?: string | null;
    decidedAt?: string | null;
    createdAt: string;
}

export interface AuditLog {
    id: number;
    entityType: string;
    entityId: string;
    action: string;
    actor: string;
    reason?: string;
    detailsJson?: string;
    createdAt: string;
}
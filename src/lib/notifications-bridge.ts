/**
 * Notifications Bridge
 * Client-safe helper methods that proxy via /api/notify server endpoint
 * Dispatches notifications simultaneously to students, all linked parents, and in-app web notifications.
 */

export interface PaymentReceiptParams {
  studentId: string;
  groupId?: string;
  amount: number;
  paymentMethod: string;
  monthYear: string;
}

export interface AttendanceNotificationParams {
  studentId: string;
  groupId?: string;
  groupName?: string;
  date: string;
  status: 'present' | 'absent' | 'late';
  homework?: 'done' | 'not_done' | 'partially' | 'none';
  notes?: string;
}

export interface DTMResultNotificationParams {
  studentId: string;
  examTitle?: string;
  examDate: string;
  directionCode?: string;
  directionTitle?: string;
  rank?: number;
  totalParticipants?: number;
  scores: {
    total: number;
    comp_math?: number;
    comp_history?: number;
    comp_lang?: number;
    subject_1?: number;
    subject_2?: number;
  };
}

export interface TestResultNotificationParams {
  studentId: string;
  testTitle: string;
  score: number;
  maxScore: number;
  percentage: number;
  timeSpent?: string;
}

/**
 * 1. Send instant payment receipt notification to student and all linked parents.
 */
export async function sendPaymentReceiptToStudentAndParents(
  params: PaymentReceiptParams
): Promise<boolean> {
  try {
    const res = await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'payment_receipt', ...params }),
    });
    if (!res.ok) {
      console.error('Payment receipt notification failed:', res.status);
      return false;
    }
    return true;
  } catch (error) {
    console.error('Error sending payment receipt notification:', error);
    return false;
  }
}

/**
 * 2. Send attendance notification (present / absent / late / homework) to student and all linked parents.
 */
export async function sendAttendanceNotificationToStudentAndParents(
  params: AttendanceNotificationParams
): Promise<boolean> {
  try {
    const res = await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'attendance', ...params }),
    });
    if (!res.ok) {
      console.error('Attendance notification failed:', res.status);
      return false;
    }
    return true;
  } catch (error) {
    console.error('Error sending attendance notification:', error);
    return false;
  }
}

/**
 * 3. Send Sunday DTM Mock test result notification to student and all linked parents.
 */
export async function sendDTMResultToStudentAndParents(
  params: DTMResultNotificationParams
): Promise<boolean> {
  try {
    const res = await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'dtm_result', ...params }),
    });
    if (!res.ok) {
      console.error('DTM result notification failed:', res.status);
      return false;
    }
    return true;
  } catch (error) {
    console.error('Error sending DTM result notification:', error);
    return false;
  }
}

/**
 * 4. Send online test attempt result notification to student and all linked parents.
 */
export async function sendTestAttemptResultToStudentAndParents(
  params: TestResultNotificationParams
): Promise<boolean> {
  try {
    const res = await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'test_result', ...params }),
    });
    if (!res.ok) {
      console.error('Test result notification failed:', res.status);
      return false;
    }
    return true;
  } catch (error) {
    console.error('Error sending test result notification:', error);
    return false;
  }
}

/**
 * 5. Send generic system notification to user and their linked parents.
 */
export async function sendSystemNotificationToUserAndParents({
  userId,
  title,
  body,
}: {
  userId: string;
  title: string;
  body: string;
}): Promise<boolean> {
  try {
    const res = await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'system_notification', userId, title, body }),
    });
    if (!res.ok) {
      console.error('System notification failed:', res.status);
      return false;
    }
    return true;
  } catch (error) {
    console.error('Error sending system notification:', error);
    return false;
  }
}

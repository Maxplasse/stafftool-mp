export type AbsenceType = 'rtt' | 'holidays_current_year' | 'holidays_previous_year';

export interface AbsenceBalance {
  type: AbsenceType;
  label: string;
  balance: number;
  expiry_date: string;
}

export interface Absence {
  id: string;
  user_id: string;
  type: AbsenceType;
  start_date: string;
  end_date: string;
  half_day?: 'morning' | 'afternoon';
  status: 'pending' | 'approved' | 'rejected';
  days_count: number;
} 
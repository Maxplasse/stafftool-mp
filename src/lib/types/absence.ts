export type AbsenceType = 
  | 'rtt' 
  | 'holidays_current_year' 
  | 'holidays_previous_year'
  | 'holidays_two_years_ago'
  | 'sick_leave'
  | 'exceptional_leave' 
  | 'unpaid_leave';

export interface AbsenceBalance {
  type: AbsenceType;
  label: string;
  balance: number;
  expiry_date: string;
  has_balance: boolean;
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
  dates_list?: string[];
  dates_with_values?: Array<{ date: string; days: number }>;
} 
import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { Absence, AbsenceType } from "@/lib/types/absence";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { format, parseISO, startOfMonth, endOfMonth, addMonths, isBefore, isWithinInterval } from "date-fns";
import { fr } from "date-fns/locale";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import * as XLSX from 'xlsx';

interface Profile {
  id: string;
  full_name: string;
  departure_date?: string | null;
}

interface DateWithValue {
  date: string;
  days: number;
}

// Extended Absence interface that includes the joined profiles data
interface AbsenceWithProfile extends Absence {
  profiles?: {
    full_name: string;
  };
  dates_with_values: DateWithValue[];
}

// Grouping interface to store absences by user
interface GroupedAbsences {
  userId: string;
  userName: string;
  totalDays: number;
  absences: AbsenceWithProfile[];
  pendingDays: number;
}

export function AbsenceManagement() {
  const [absences, setAbsences] = useState<AbsenceWithProfile[]>([]);
  const [groupedAbsences, setGroupedAbsences] = useState<GroupedAbsences[]>([]);
  const [consultants, setConsultants] = useState<Profile[]>([]);
  const [selectedUser, setSelectedUser] = useState<string>("all");
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [isLoading, setIsLoading] = useState(true);
  const [selectedConsultant, setSelectedConsultant] = useState<GroupedAbsences | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  // Fetch consultants
  useEffect(() => {
    async function fetchConsultants() {
      try {
        const today = new Date().toISOString().split('T')[0];
        
        const { data, error } = await supabase
          .from('profiles')
          .select(`
            id,
            full_name,
            departure_date,
            user_roles (
              role
            )
          `)
          .eq('user_roles.role', 'consultant')
          .or(`departure_date.is.null,departure_date.gt.${today}`);

        if (error) throw error;
        
        if (data) {
          // Sort consultants alphabetically by full_name
          const sortedConsultants = [...data].sort((a, b) => 
            a.full_name.localeCompare(b.full_name, 'fr', { sensitivity: 'base' })
          );
          setConsultants(sortedConsultants);
        }
      } catch (error) {
        console.error('Error fetching consultants:', error);
      }
    }

    fetchConsultants();
  }, []);

  // Fetch absences for the selected month and user
  useEffect(() => {
    async function fetchAbsences() {
      try {
        setIsLoading(true);
        
        const start = startOfMonth(currentMonth);
        const end = endOfMonth(currentMonth);
        const nextMonth = addMonths(start, 1);
        
        // Format dates for query
        const startStr = start.toISOString().split('T')[0];
        const endStr = end.toISOString().split('T')[0];
        const nextMonthStr = nextMonth.toISOString().split('T')[0];
        
        // Build the query
        let query = supabase
          .from('absences')
          .select(`
            *,
            profiles (
              id,
              full_name,
              departure_date
            )
          `)
          .or(`and(start_date.gte.${startStr},start_date.lt.${nextMonthStr}),and(end_date.gte.${startStr},end_date.lt.${nextMonthStr}),and(start_date.lte.${startStr},end_date.gte.${nextMonthStr})`);
        
        // Filter by user if not "all"
        if (selectedUser !== "all") {
          query = query.eq('user_id', selectedUser);
        }
        
        const { data, error } = await query;

        if (error) throw error;
        
        if (data) {
          // Filter out absences for consultants who have left
          const today = new Date();
          const filteredData = data.filter((absence: any) => {
            const departureDate = absence.profiles?.departure_date;
            return !departureDate || isBefore(today, new Date(departureDate));
          });
          
          setAbsences(filteredData as AbsenceWithProfile[]);
        }
      } catch (error) {
        console.error('Error fetching absences:', error);
      } finally {
        setIsLoading(false);
      }
    }

    fetchAbsences();
  }, [currentMonth, selectedUser]);

  // Group absences by user and include all consultants
  useEffect(() => {
    // Create grouped object with all consultants
    const grouped: Record<string, GroupedAbsences> = {};
    
    // Get month range
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    
    // Initialize with all active consultants (even those without absences)
    consultants.forEach(consultant => {
      grouped[consultant.id] = {
        userId: consultant.id,
        userName: consultant.full_name,
        totalDays: 0,
        absences: [],
        pendingDays: 0
      };
    });
    
    // Add absence data
    absences.forEach(absence => {
      const userId = absence.user_id;
      const userName = absence.profiles?.full_name || 'Unknown';
      
      if (!grouped[userId]) {
        // This handles cases where a user might have absences but isn't in the consultants list
        grouped[userId] = {
          userId,
          userName,
          totalDays: 0,
          absences: [],
          pendingDays: 0
        };
      }
      
      // Add the absence to user's list
      grouped[userId].absences.push(absence);
      
      // Count days only for the current month using dates_with_values
      let daysInMonth = 0;
      let pendingDaysInMonth = 0;
      
      if (absence.dates_with_values && Array.isArray(absence.dates_with_values)) {
        absence.dates_with_values.forEach(dateObj => {
          const absenceDate = parseISO(dateObj.date);
          
          // Check if the date is within the current month
          if (isWithinInterval(absenceDate, { start: monthStart, end: monthEnd })) {
            daysInMonth += dateObj.days;
            
            // Count pending days
            if (absence.status === 'pending') {
              pendingDaysInMonth += dateObj.days;
            }
          }
        });
      }
      
      grouped[userId].totalDays += daysInMonth;
      grouped[userId].pendingDays += pendingDaysInMonth;
    });

    // Filter if a specific user is selected
    let groupedValues = Object.values(grouped);
    
    if (selectedUser !== "all") {
      groupedValues = groupedValues.filter(group => group.userId === selectedUser);
    }
    
    // Sort alphabetically by user name
    groupedValues.sort((a, b) => a.userName.localeCompare(b.userName, 'fr', { sensitivity: 'base' }));
    
    setGroupedAbsences(groupedValues);
  }, [absences, consultants, selectedUser, currentMonth]);

  // Opens dialog with consultant details
  const openConsultantDetails = (consultant: GroupedAbsences) => {
    setSelectedConsultant(consultant);
    setDialogOpen(true);
  };

  // Format absence type display
  const getFormattedAbsenceType = (type: AbsenceType) => {
    const typeMap: Record<AbsenceType, string> = {
      'holidays_current_year': 'Congés payés',
      'holidays_previous_year': 'Congés payés (N-1)',
      'holidays_two_years_ago': 'Congés payés (N-2)',
      'unpaid_leave': 'Congés sans solde', 
      'sick_leave': 'Maladie',
      'rtt': 'RTT',
      'exceptional_leave': 'Congé exceptionnel'
    };
    
    return typeMap[type] || type;
  };

  // Format status display
  const getStatusDisplay = (status: string) => {
    const statusMap: Record<string, { label: string, variant: "default" | "outline" | "secondary" | "destructive" }> = {
      'pending': { label: 'En attente', variant: 'outline' },
      'approved': { label: 'Approuvé', variant: 'default' },
      'rejected': { label: 'Rejeté', variant: 'destructive' }
    };
    
    return statusMap[status] || { label: status, variant: 'secondary' };
  };

  // Navigate to previous month
  const handlePrevMonth = () => {
    setCurrentMonth(prev => addMonths(prev, -1));
  };

  // Navigate to next month
  const handleNextMonth = () => {
    setCurrentMonth(prev => addMonths(prev, 1));
  };

  // Format the month display
  const formatMonthDisplay = (date: Date) => {
    return format(date, 'MMMM yyyy', { locale: fr });
  };

  // Calculate days in month for an absence
  const calculateDaysInMonth = (absence: AbsenceWithProfile) => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    let daysInMonth = 0;
    
    if (absence.dates_with_values && Array.isArray(absence.dates_with_values)) {
      absence.dates_with_values.forEach(dateObj => {
        const absenceDate = parseISO(dateObj.date);
        
        // Check if the date is within the current month
        if (isWithinInterval(absenceDate, { start: monthStart, end: monthEnd })) {
          daysInMonth += dateObj.days;
        }
      });
    }
    
    return daysInMonth;
  };

  // Check if absence has any days in the current month
  const hasAbsenceDaysInMonth = (absence: AbsenceWithProfile) => {
    return calculateDaysInMonth(absence) > 0;
  };

  // Get the first date of absence within the current month
  const getFirstDateInMonth = (absence: AbsenceWithProfile) => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    
    if (!absence.dates_with_values || !Array.isArray(absence.dates_with_values)) {
      return parseISO(absence.start_date);
    }
    
    // Filter dates within the month and sort them
    const datesInMonth = absence.dates_with_values
      .filter(dateObj => {
        const absenceDate = parseISO(dateObj.date);
        return isWithinInterval(absenceDate, { start: monthStart, end: monthEnd });
      })
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    
    // Return the first date or fallback to absence start date
    return datesInMonth.length > 0 
      ? parseISO(datesInMonth[0].date) 
      : parseISO(absence.start_date);
  };

  // Get the last date of absence within the current month
  const getLastDateInMonth = (absence: AbsenceWithProfile) => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    
    if (!absence.dates_with_values || !Array.isArray(absence.dates_with_values)) {
      return parseISO(absence.end_date);
    }
    
    // Filter dates within the month and sort them
    const datesInMonth = absence.dates_with_values
      .filter(dateObj => {
        const absenceDate = parseISO(dateObj.date);
        return isWithinInterval(absenceDate, { start: monthStart, end: monthEnd });
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    
    // Return the last date or fallback to absence end date
    return datesInMonth.length > 0 
      ? parseISO(datesInMonth[0].date) 
      : parseISO(absence.end_date);
  };

  // Export absences to Excel
  const exportToExcel = () => {
    if (groupedAbsences.length === 0) return;
    
    // Create data array for the detailed sheet
    const detailedData: any[] = [];

    // Add headers to detailed sheet
    detailedData.push(['Consultant', 'Type d\'absence', 'Nombre de jours', 'Statut', 'Détail des dates']);
    
    // Get month range for filtering
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    
    // Process all consultants
    groupedAbsences.forEach(group => {
      // Group absences by type for this consultant
      const absencesByType: Record<string, {
        days: number;
        status: string;
        dateDetails: string[];
      }> = {};
      
      // Process absences for grouping
      group.absences
        .filter(absence => hasAbsenceDaysInMonth(absence))
        .forEach(absence => {
          const absenceType = getFormattedAbsenceType(absence.type);
          const days = calculateDaysInMonth(absence);
          const status = getStatusDisplay(absence.status).label;
          const dateRange = `${format(getFirstDateInMonth(absence), 'dd/MM/yyyy')} - ${format(getLastDateInMonth(absence), 'dd/MM/yyyy')}`;
          
          // Initialize or update the group
          if (!absencesByType[absenceType]) {
            absencesByType[absenceType] = {
              days: 0,
              status: status,
              dateDetails: []
            };
          }
          
          absencesByType[absenceType].days += days;
          absencesByType[absenceType].dateDetails.push(dateRange);
          
          // If we have mixed statuses, note that
          if (absencesByType[absenceType].status !== status) {
            absencesByType[absenceType].status = 'Mixte';
          }
        });
      
      // Add the grouped data to the detailed sheet
      Object.entries(absencesByType).forEach(([type, data]) => {
        detailedData.push([
          group.userName,
          type,
          data.days,
          data.status,
          data.dateDetails.join(', ')
        ]);
      });
    });
    
    // Create workbook and add only the detailed sheet
    const wb = XLSX.utils.book_new();
    const detailedWs = XLSX.utils.aoa_to_sheet(detailedData);
    
    // Add worksheet to workbook (only the detailed sheet)
    XLSX.utils.book_append_sheet(wb, detailedWs, "Absences par consultant");
    
    // Generate filename with current month and year
    const fileName = `Absences_${format(currentMonth, 'MMMM_yyyy', { locale: fr })}.xlsx`;
    
    // Save workbook as an XLSX file
    XLSX.writeFile(wb, fileName);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Absences par consultant</CardTitle>
        <div className="flex items-center space-x-4">
          <Select
            value={selectedUser}
            onValueChange={setSelectedUser}
          >
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Sélectionner un consultant" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les consultants</SelectItem>
              {consultants.map(consultant => (
                <SelectItem key={consultant.id} value={consultant.id}>
                  {consultant.full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          
          <div className="flex items-center space-x-2">
            <Button variant="outline" size="icon" onClick={handlePrevMonth}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="min-w-[140px] text-center font-medium">
              {formatMonthDisplay(currentMonth)}
            </div>
            <Button variant="outline" size="icon" onClick={handleNextMonth}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex justify-between mb-4">
          <h3 className="text-lg font-medium">Vue d'ensemble</h3>
          <Button 
            onClick={exportToExcel} 
            className="flex items-center gap-1"
            disabled={isLoading || groupedAbsences.length === 0}
          >
            <Download className="h-4 w-4" />
            <span>Exporter vers Excel</span>
          </Button>
        </div>
        
        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Consultant</TableHead>
                <TableHead>Jours d'absence</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {groupedAbsences.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={2} className="text-center py-8 text-muted-foreground">
                    Aucun consultant trouvé pour cette période
                  </TableCell>
                </TableRow>
              ) : (
                groupedAbsences.map(group => (
                  <TableRow 
                    key={group.userId} 
                    className={`hover:bg-muted/50 ${group.absences.length > 0 ? 'cursor-pointer' : ''}`}
                    onClick={() => group.absences.length > 0 && openConsultantDetails(group)}
                  >
                    <TableCell>
                      <div className="font-medium">{group.userName}</div>
                      {group.absences.length === 0 && (
                        <div className="text-muted-foreground text-sm">Aucune absence</div>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">
                        {group.totalDays} jour{group.totalDays > 1 || group.totalDays === 0 ? 's' : ''}
                        {group.pendingDays > 0 && (
                          <span className="text-muted-foreground ml-1">
                            (dont {group.pendingDays} en attente)
                          </span>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        )}

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-3xl max-h-[90vh]">
            <DialogHeader>
              <DialogTitle>
                Absences de {selectedConsultant?.userName || ''}
              </DialogTitle>
            </DialogHeader>
            
            <ScrollArea className="max-h-[calc(90vh-100px)] overflow-auto">
              {selectedConsultant && (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Type</TableHead>
                      <TableHead>Date de début</TableHead>
                      <TableHead>Date de fin</TableHead>
                      <TableHead>Jours dans le mois</TableHead>
                      <TableHead>Statut</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selectedConsultant.absences
                      .filter(hasAbsenceDaysInMonth)
                      .map(absence => (
                        <TableRow key={absence.id}>
                          <TableCell>{getFormattedAbsenceType(absence.type)}</TableCell>
                          <TableCell>{format(getFirstDateInMonth(absence), 'dd/MM/yyyy')}</TableCell>
                          <TableCell>{format(getLastDateInMonth(absence), 'dd/MM/yyyy')}</TableCell>
                          <TableCell>{calculateDaysInMonth(absence)}</TableCell>
                          <TableCell>
                            <Badge variant={getStatusDisplay(absence.status).variant}>
                              {getStatusDisplay(absence.status).label}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              )}
            </ScrollArea>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
} 
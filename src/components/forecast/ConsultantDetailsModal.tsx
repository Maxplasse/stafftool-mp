import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MissionConsultant } from "@/lib/forecast";
import React, { useEffect, useState } from "react";
import { useAbsences } from "@/hooks/useAbsences";
import { getWorkingDaysInMonth } from "@/lib/utils/holidays";
import { supabase } from "@/integrations/supabase/client";
import { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { Info } from "lucide-react";

// Extended interface to ensure status is one of our specific types
interface ExtendedMissionConsultant extends Omit<MissionConsultant, 'status'> {
  status?: 'pipeline' | 'signed' | 'completed';
  // Add properties for storing pipeline information
  pipelineId?: string;
  pipelineDays?: { month: string; days: number; tjm?: number }[];
}

interface ConsultantDetailsModalProps {
  consultant: {
    id: string;
    full_name: string;
    missions: ExtendedMissionConsultant[];
  } | null;
  year: number;
  month?: number;
  isOpen: boolean;
  onClose: () => void;
}

export function ConsultantDetailsModal({ consultant, year, month, isOpen, onClose }: ConsultantDetailsModalProps) {
  if (!consultant) return null;

  const months = [
    "Janv.", "Fév.", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Aout", "Sept.", "Oct.", "Nov.", "Dec."
  ];

  // Delay tooltip showing to prevent auto-open on modal mount
  const [enableTooltips, setEnableTooltips] = useState(false);
  
  // Reset tooltip state whenever modal is opened
  useEffect(() => {
    if (isOpen) {
      setEnableTooltips(false);
      const timer = setTimeout(() => {
        setEnableTooltips(true);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  // Function to check if a month is in the past
  const isPastMonth = (monthIndex: number) => {
    const currentDate = new Date();
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth(); // 0-indexed
    
    return (year < currentYear) || (year === currentYear && monthIndex < currentMonth);
  };

  // State for metrics
  const [metrics, setMetrics] = useState<{
    totalDaysDeclared: number[];
    totalDaysBilled: number[];
    absenceDays: number[];
    workingDays: number[];
    intercontractDays: number[];
    staffingRate: number[];
    billingRateWithoutPipe: number[];
    billingRateWithPipe: number[];
  }>({
    totalDaysDeclared: Array(12).fill(0),
    totalDaysBilled: Array(12).fill(0),
    absenceDays: Array(12).fill(0),
    workingDays: Array(12).fill(0),
    intercontractDays: Array(12).fill(0),
    staffingRate: Array(12).fill(0),
    billingRateWithoutPipe: Array(12).fill(0),
    billingRateWithPipe: Array(12).fill(0)
  });

  // Initialize arrays to hold CRA data for each month
  const [totalDaysDeclaredFromCra, setTotalDaysDeclaredFromCra] = useState<number[]>(Array(12).fill(0));
  // State for reported days by mission
  const [reportedDays, setReportedDays] = useState<Record<string, number[]>>({});

  // Get user_id from the consultant data
  const { data: absences } = useAbsences(year, undefined, consultant.id, "approved");

  // Calculate absence days per month
  const absenceDays = months.map((_, index) => {
    const month = index + 1;
    const monthStr = `${year}-${String(month).padStart(2, '0')}`;

    return absences?.reduce((total, absence) => {
      // Use dates_with_values field if available
      if (absence.dates_with_values?.length) {
        return total + absence.dates_with_values
          .filter(item => item.date.startsWith(monthStr))
          .reduce((sum, item) => sum + item.days, 0);
      }
      
      // Fallback to old calculation method
      // Generate dates list between start and end date
      const dates = [];
      const currentDate = new Date(absence.start_date);
      const endDate = new Date(absence.end_date);
      
      while (currentDate <= endDate) {
        dates.push(currentDate.toISOString().split('T')[0]);
        currentDate.setDate(currentDate.getDate() + 1);
      }

      // Count days in this month
      const daysInMonth = dates.filter(date => 
        date.startsWith(monthStr)
      ).length;

      if (daysInMonth > 0) {
        // If this is the last date and it's a half day
        const isLastDayInMonth = dates
          .filter(date => date.startsWith(monthStr))
          .includes(dates[dates.length - 1]);

        if (isLastDayInMonth && absence.half_day) {
          return total + daysInMonth - 0.5;
        }
        return total + daysInMonth;
      }
      return total;
    }, 0) || 0;
  });
  
  // Calculate metrics
  useEffect(() => {
    if (!consultant) return;
    
    // Calculate working days for each month
    const workingDays = Array(12).fill(0).map((_, index) => 
      getWorkingDaysInMonth(year, index)
    );
    
    // Fetch CRA data for consultant
    const fetchCraData = async () => {
      // Initialize arrays to hold data for each month
      const totalDaysDeclaredFromCra = Array(12).fill(0);
      let missionReportedDays: Record<string, number[]> = {};
      
      try {
        // Get CRA data for this consultant for the selected year
        const yearStart = `${year}-01-01`;
        const yearEnd = `${year}-12-31`;
        
        // Query to get CRA entries with date in the selected year range
        const { data: craData, error } = await supabase
          .from('cra')
          .select('*')
          .eq('user_id', consultant.id)
          .gte('date', yearStart)
          .lte('date', yearEnd);
          
        // Second query to fetch entries with days_values that might not be caught by date range
        const { data: craDataWithDaysValues, error: daysValuesError } = await supabase
          .from('cra')
          .select('*')
          .eq('user_id', consultant.id)
          .not('days_values', 'is', null);
        
        // Combine results, deduplicating by ID
        const combinedCraData = [...(craData || [])];
        if (craDataWithDaysValues?.length) {
          const existingIds = new Set(combinedCraData.map(entry => entry.id));
          craDataWithDaysValues.forEach(entry => {
            if (!existingIds.has(entry.id)) {
              combinedCraData.push(entry);
            }
          });
        }
        
        if (error || daysValuesError) {
          console.error('Error fetching CRA data:', error || daysValuesError);
        } else {
          // Create a map of unique mission IDs
          const uniqueMissionIds = new Set<string>();
          consultant.missions.forEach(mission => {
            if (mission.mission?.id) {
              uniqueMissionIds.add(mission.mission.id);
            }
          });
          
          // Initialize missionReportedDays with zeroes for all months for each unique mission
          uniqueMissionIds.forEach(missionId => {
            missionReportedDays[missionId] = Array(12).fill(0);
          });
          
          // Process CRA data
          if (combinedCraData && combinedCraData.length > 0) {
            combinedCraData.forEach(cra => {
              const missionId = cra.mission_id;
              
              // Skip if no mission ID
              if (!missionId) return;
              
              // Initialize array for this mission if not exists (might be needed for missions not in the consultant.missions list)
              if (!missionReportedDays[missionId]) {
                missionReportedDays[missionId] = Array(12).fill(0);
              }
              
              // Prioritize days_values if available (contains more detailed information)
              // Otherwise fall back to the date field and days_count
              if (cra.days_values) {
                try {
                  // Parse JSON if it's a string
                  let daysValues = cra.days_values;
                  if (typeof daysValues === 'string') {
                    try {
                      daysValues = JSON.parse(daysValues);
                    } catch (e) {
                      console.error('Failed to parse days_values JSON string:', e);
                      return; // Skip this entry
                    }
                  }
                  
                  if (daysValues && typeof daysValues === 'object') {
                    // Process each day's value
                    Object.entries(daysValues).forEach(([dateStr, value]) => {
                      if (!value) return;
                      
                      // Convert value to number
                      const numValue = typeof value === 'number' ? value : 
                                      typeof value === 'string' ? parseFloat(value) : 0;
                      
                      if (numValue <= 0) return;
                      
                      // Extract month from date string
                      let month = -1;
                      
                      if (dateStr.includes('-')) {
                        // Format: "2025-03-06"
                        const parts = dateStr.split('-');
                        if (parts.length >= 2) {
                          // Verify year matches selected year
                          const dateYear = parseInt(parts[0], 10);
                          if (dateYear !== year) return;
                          
                          month = parseInt(parts[1], 10) - 1; // 0-indexed
                        }
                      } else if (dateStr.match(/^\d{8}$/)) {
                        // Format: "20250306"
                        const dateYear = parseInt(dateStr.substring(0, 4), 10);
                        if (dateYear !== year) return;
                        
                        month = parseInt(dateStr.substring(4, 6), 10) - 1;
                      }
                      
                      // Skip if invalid month
                      if (month < 0 || month > 11) return;
                      
                      // Add to totals
                      missionReportedDays[missionId][month] += numValue;
                      totalDaysDeclaredFromCra[month] += numValue;
                    });
                  }
                } catch (e) {
                  console.error('Error processing days_values for mission', missionId, e);
                }
              } 
              // Only process date and days_count if days_values wasn't processed
              else if (cra.date) {
                const date = new Date(cra.date);
                const month = date.getMonth();
                const value = parseFloat(cra.days_count) || 0;
                
                if (value > 0) {
                  missionReportedDays[missionId][month] += value;
                  totalDaysDeclaredFromCra[month] += value;
                }
              }
            });
          }
          
          // Update state with processed data
          setReportedDays(missionReportedDays);
          setTotalDaysDeclaredFromCra(totalDaysDeclaredFromCra);
        }
        
        // Sort missions by type and group billable missions by client
        const sortedMissions = (() => {
          if (!consultant?.missions?.length) return [];
          
          // First, group missions by mission ID
          const missionGroups: Record<string, ExtendedMissionConsultant[]> = {};
          consultant.missions.forEach(mission => {
            const missionId = mission.mission.id;
            if (!missionGroups[missionId]) {
              missionGroups[missionId] = [];
            }
            missionGroups[missionId].push(mission);
          });
          
          // Merge missions with the same mission ID
          const mergedMissions: ExtendedMissionConsultant[] = Object.entries(missionGroups).map(([missionId, missions]) => {
            if (missions.length === 1) return missions[0]; // No need to merge if there's only one
            
            // Check if we have both signed and pipeline missions for the same mission ID
            const signedMission = missions.find(m => m.status !== 'pipeline');
            const pipelineMission = missions.find(m => m.status === 'pipeline');
            
            // If we have both, use signed as base and add pipeline data
            if (signedMission && pipelineMission) {
              // Create a deep copy of the signed mission
              const mergedMission = JSON.parse(JSON.stringify(signedMission));
              
              // Add pipeline data
              mergedMission.pipelineId = pipelineMission.id;
              mergedMission.pipelineDays = JSON.parse(JSON.stringify(pipelineMission.monthly_days));
              
              return mergedMission;
            }
            
            // If we have multiple missions but not both types, just merge them
            const mergedMission = JSON.parse(JSON.stringify(missions[0]));
            
            // Get all unique months across all missions with the same ID
            const uniqueMonths = new Set<string>();
            missions.forEach(mission => {
              mission.monthly_days.forEach(md => {
                uniqueMonths.add(md.month);
              });
            });
            
            // Create a monthly_days array with all months and sum up days
            mergedMission.monthly_days = Array.from(uniqueMonths).map(month => {
              const totalDays = missions.reduce((sum, m) => {
                const monthData = m.monthly_days.find(monthItem => monthItem.month === month);
                return sum + (monthData?.days || 0);
              }, 0);
              
              return { month, days: totalDays };
            });
            
            return mergedMission;
          });
          
          // Separate missions by type
          const billableMissions = mergedMissions.filter(m => m.mission.type === 'billable');
          const internalMissions = mergedMissions.filter(m => m.mission.type === 'internal');
          const otherMissions = mergedMissions.filter(m => 
            m.mission.type !== 'billable' && m.mission.type !== 'internal'
          );
          
          // Further separate billable missions by status
          const billableSignedMissions = billableMissions.filter(m => m.status !== 'pipeline');
          const billablePipelineMissions = billableMissions.filter(m => m.status === 'pipeline');
          
          // Group billable signed missions by client
          const clientGroups: { [clientName: string]: ExtendedMissionConsultant[] } = {};
          billableSignedMissions.forEach(mission => {
            const clientName = mission.mission.client?.name || 'Sans client';
            if (!clientGroups[clientName]) {
              clientGroups[clientName] = [];
            }
            clientGroups[clientName].push(mission);
          });
          
          // Group billable pipeline missions by client
          const pipelineClientGroups: { [clientName: string]: ExtendedMissionConsultant[] } = {};
          billablePipelineMissions.forEach(mission => {
            const clientName = mission.mission.client?.name || 'Sans client';
            if (!pipelineClientGroups[clientName]) {
              pipelineClientGroups[clientName] = [];
            }
            pipelineClientGroups[clientName].push(mission);
          });
          
          // Flatten grouped billable missions
          const sortedBillableSignedMissions = Object.keys(clientGroups).sort().flatMap(client => clientGroups[client]);
          const sortedBillablePipelineMissions = Object.keys(pipelineClientGroups).sort().flatMap(client => pipelineClientGroups[client]);
          
          // Combine all missions in the desired order:
          // 1. Billable signed missions grouped by client
          // 2. Billable pipeline missions grouped by client
          // 3. Internal missions
          // 4. Other missions
          return [...sortedBillableSignedMissions, ...sortedBillablePipelineMissions, ...internalMissions, ...otherMissions];
        })();

        // Get unique missions (already grouped by mission ID in sortedMissions)
        const uniqueMissions = sortedMissions;
        
        // Calculate days from mission allocations for all months
        const totalDaysDeclaredFromMissions = Array(12).fill(0).map((_, index) => {
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          return uniqueMissions.reduce((total, mission) => {
            const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
            return total + days;
          }, 0);
        });
        
        // Calculate billable days per month (excluding internal missions)
        const totalDaysBilled = Array(12).fill(0).map((_, index) => {
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          
          // Pour les mois passés avec des données CRA, utiliser les jours rapportés
          if (isPastMonth(index)) {
            const billableDays = uniqueMissions
              .filter(mission => mission.mission.type === 'billable' && mission.status !== 'pipeline')
              .reduce((total, mission) => {
                // Utiliser les jours rapportés dans le CRA si disponibles
                if (mission.mission?.id && reportedDays[mission.mission.id]) {
                  const reportedDaysValue = reportedDays[mission.mission.id][index] || 0;
                  console.log(`[Modal] Mission ${mission.mission.label} - Mois ${monthStr} - Jours rapportés CRA: ${reportedDaysValue}`);
                  return total + reportedDaysValue;
                }
                // Sinon utiliser les jours alloués
                const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
                console.log(`[Modal] Mission ${mission.mission.label} - Mois ${monthStr} - Jours alloués (pas de CRA): ${days}`);
                return total + days;
              }, 0);
              
            console.log(`[Modal] Total jours facturés pour ${monthStr} (mois passé): ${billableDays}`);
            return billableDays;
          }
          
          // Pour les mois futurs, utiliser les jours alloués
          const billableDays = uniqueMissions
            .filter(mission => mission.mission.type === 'billable' && mission.status !== 'pipeline')
            .reduce((total, mission) => {
              const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
              if (days > 0) {
                console.log(`[Modal] Mission ${mission.mission.label} - Mois ${monthStr} - Jours alloués: ${days}`);
              }
              return total + days;
            }, 0);
            
          console.log(`[Modal] Total jours facturés pour ${monthStr} (mois futur): ${billableDays}`);
          return billableDays;
        });
        
        // Calculate pipeline days per month (only billable missions with pipeline status)
        const pipelineDays = Array(12).fill(0).map((_, index) => {
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          return uniqueMissions
            .filter(mission => mission.mission.type === 'billable' && mission.status === 'pipeline')
            .reduce((total, mission) => {
              const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
              return total + days;
            }, 0);
        });
        
        // Calculate total valid mission days for billing rate calculation
        // Excludes internal missions with pipeline status
        const totalValidMissionDays = Array(12).fill(0).map((_, index) => {
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          return uniqueMissions
            .filter(mission => !(mission.mission.type === 'internal' && mission.status === 'pipeline'))
            .reduce((total, mission) => {
              const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
              return total + days;
            }, 0);
        });
        
        // Use CRA data for past months and mission allocations for future months
        const totalDaysDeclared = Array(12).fill(0).map((_, index) => {
          const isPastMonthValue = isPastMonth(index);
          if (isPastMonthValue && totalDaysDeclaredFromCra[index] > 0) {
            return totalDaysDeclaredFromCra[index];
          } else {
            return totalDaysDeclaredFromMissions[index];
          }
        });
        
        // Calculate billable days from CRA for past months
        const billableDaysFromCra = Array(12).fill(0).map((_, index) => {
          return uniqueMissions
            .filter(mission => mission.mission.type === 'billable' && mission.status !== 'pipeline')
            .reduce((total, mission) => {
              // Use reported days for this mission if available
              if (mission.mission?.id && reportedDays[mission.mission.id] && isPastMonth(index)) {
                return total + (reportedDays[mission.mission.id][index] || 0);
              }
              return total;
            }, 0);
        });
        
        // Calculate billable days with pipeline from CRA for past months
        const billableDaysWithPipeFromCra = Array(12).fill(0).map((_, index) => {
          // For past months, we should use the same calculation as billableDaysFromCra (no pipeline)
          if (isPastMonth(index)) {
            return billableDaysFromCra[index];
          }
          
          // For future months, include all billable missions (both regular and pipeline)
          // but exclude internal missions entirely
          return uniqueMissions
            .filter(mission => mission.mission.type === 'billable')
            .reduce((total, mission) => {
              // Use reported days for this mission if available
              if (mission.mission?.id && reportedDays[mission.mission.id] && isPastMonth(index)) {
                return total + (reportedDays[mission.mission.id][index] || 0);
              }
              
              // For future months, use the allocation from monthly_days
              const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
              const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
              return total + days;
            }, 0);
        });
        
        // Calculate inter-contract days
        const intercontractDays = workingDays.map((days, index) => {
          return days - totalDaysDeclared[index] - absenceDays[index];
        });
        
        // Calculate days for staffing rate and billing rate calculation
        const adjustedTotalDays = workingDays.map((days, index) => {
          return Math.max(0, days - absenceDays[index]);
        });
        
        // For staffing rate: Use signed missions for past months, include pipeline for future
        const staffingRate = adjustedTotalDays.map((adjustedDays, index) => {
          const isPastMonthValue = isPastMonth(index);
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          
          let daysToUse = 0;
          
          if (isPastMonthValue && totalDaysDeclaredFromCra[index] > 0) {
            // For past months with CRA data, use reported days
            daysToUse = totalDaysDeclaredFromCra[index];
          } else if (isPastMonthValue) {
            // For past months without CRA data, use only non-pipeline mission days
            daysToUse = uniqueMissions
              .filter(mission => mission.status !== 'pipeline')
              .reduce((total, mission) => {
                const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
                return total + days;
              }, 0);
          } else {
            // For future months, include all missions including pipeline
            daysToUse = uniqueMissions.reduce((total, mission) => {
              const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
              return total + days;
            }, 0);
          }
          
          return adjustedDays > 0 ? (daysToUse / adjustedDays) * 100 : 0;
        });
        
        // For billing rate without pipeline: only use non-pipeline billable missions
        const billingRateWithoutPipe = adjustedTotalDays.map((adjustedDays, index) => {
          const isPastMonthValue = isPastMonth(index);
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          
          let daysToUse = 0;
          
          if (isPastMonthValue && billableDaysFromCra) {
            // Use billable days from CRA for past months
            daysToUse = billableDaysFromCra[index];
          } else {
            // Otherwise use mission allocation data for billable non-pipeline missions
            daysToUse = uniqueMissions
              .filter(mission => mission.mission.type === 'billable' && mission.status !== 'pipeline')
              .reduce((total, mission) => {
                const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
                return total + days;
              }, 0);
          }
          
          return adjustedDays > 0 ? (daysToUse / adjustedDays) * 100 : 0;
        });
        
        // For billing rate with pipeline: include pipeline for current and future months
        const billingRateWithPipe = adjustedTotalDays.map((adjustedDays, index) => {
          const isPastMonthValue = isPastMonth(index);
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          
          let daysToUse = 0;
          
          if (isPastMonthValue && billableDaysFromCra) {
            // For past months (not including current month), use reported billable days (no pipeline)
            daysToUse = billableDaysFromCra[index];
          } else {
            // For current and future months, include all billable missions (both normal and pipeline)
            daysToUse = uniqueMissions
              .filter(mission => mission.mission.type === 'billable')
              .reduce((total, mission) => {
                const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
                return total + days;
              }, 0);
          }
          
          return adjustedDays > 0 ? (daysToUse / adjustedDays) * 100 : 0;
        });
        
        setMetrics({
          totalDaysDeclared,
          totalDaysBilled,
          absenceDays,
          workingDays,
          intercontractDays,
          staffingRate,
          billingRateWithPipe,
          billingRateWithoutPipe
        });
        
      } catch (error) {
        console.error('Error fetching or processing CRA data:', error);
        
        // Use the already grouped and processed missions from sortedMissions
        const uniqueMissions = sortedMissions;
        
        // Fallback to mission allocation data if CRA fetch fails
        const totalDaysDeclared = Array(12).fill(0).map((_, index) => {
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          return uniqueMissions.reduce((total, mission) => {
            const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
            return total + days;
          }, 0);
        });
        
        // Calculate other metrics as before
        const totalDaysBilled = Array(12).fill(0).map((_, index) => {
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          return uniqueMissions
            .filter(mission => mission.mission.type === 'billable' && mission.status !== 'pipeline')
            .reduce((total, mission) => {
              const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
              return total + days;
            }, 0);
        });
        
        // Calculate total valid mission days for billing rate calculation
        const totalValidMissionDays = Array(12).fill(0).map((_, index) => {
          const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
          return uniqueMissions
            .filter(mission => !(mission.mission.type === 'internal' && mission.status === 'pipeline'))
            .reduce((total, mission) => {
              const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
              return total + days;
            }, 0);
        });
        
        // Calculate other metrics based on mission data
        const intercontractDays = workingDays.map((days, index) => {
          return days - totalDaysDeclared[index] - absenceDays[index];
        });
        
        const staffingRate = workingDays.map((days, index) => {
          const adjustedWorkingDays = Math.max(0, days - absenceDays[index]);
          // Calcul du taux et cap à 100% maximum
          const rate = adjustedWorkingDays > 0 ? (totalDaysDeclared[index] / adjustedWorkingDays) * 100 : 0;
          return Math.min(rate, 100);
        });
        
        const billingRateWithoutPipe = workingDays.map((days, index) => {
          const adjustedWorkingDays = Math.max(0, days - absenceDays[index]);
          // Calcul du taux et cap à 100% maximum
          const rate = adjustedWorkingDays > 0 ? (totalDaysBilled[index] / adjustedWorkingDays) * 100 : 0;
          return Math.min(rate, 100);
        });
        
        const billingRateWithPipe = workingDays.map((days, index) => {
          const adjustedWorkingDays = Math.max(0, days - absenceDays[index]);
          // Calcul du taux et cap à 100% maximum
          const rate = adjustedWorkingDays > 0 ? (totalValidMissionDays[index] / adjustedWorkingDays) * 100 : 0;
          return Math.min(rate, 100);
        });
        
        setMetrics({
          totalDaysDeclared,
          totalDaysBilled,
          absenceDays,
          workingDays,
          intercontractDays,
          staffingRate,
          billingRateWithPipe,
          billingRateWithoutPipe
        });
      }
    };
    
    fetchCraData();
  }, [consultant, year, absenceDays]);

  // Remove the helper function entirely
  const getFutureMonthStyle = (index: number) => {
    return {}; // Return empty object instead of background style
  };

  // Sort missions by type and group billable missions by client
  const sortedMissions = (() => {
    if (!consultant?.missions?.length) return [];
    
    // First, group missions by mission ID
    const missionGroups: Record<string, ExtendedMissionConsultant[]> = {};
    consultant.missions.forEach(mission => {
      const missionId = mission.mission.id;
      if (!missionGroups[missionId]) {
        missionGroups[missionId] = [];
      }
      missionGroups[missionId].push(mission);
    });
    
    // Merge missions with the same mission ID
    const mergedMissions: ExtendedMissionConsultant[] = Object.entries(missionGroups).map(([missionId, missions]) => {
      if (missions.length === 1) return missions[0]; // No need to merge if there's only one
      
      // Check if we have both signed and pipeline missions for the same mission ID
      const signedMission = missions.find(m => m.status !== 'pipeline');
      const pipelineMission = missions.find(m => m.status === 'pipeline');
      
      // If we have both, use signed as base and add pipeline data
      if (signedMission && pipelineMission) {
        // Create a deep copy of the signed mission
        const mergedMission = JSON.parse(JSON.stringify(signedMission));
        
        // Add pipeline data
        mergedMission.pipelineId = pipelineMission.id;
        mergedMission.pipelineDays = JSON.parse(JSON.stringify(pipelineMission.monthly_days));
        
        return mergedMission;
      }
      
      // If we have multiple missions but not both types, just merge them
      const mergedMission = JSON.parse(JSON.stringify(missions[0]));
      
      // Get all unique months across all missions with the same ID
      const uniqueMonths = new Set<string>();
      missions.forEach(mission => {
        mission.monthly_days.forEach(md => {
          uniqueMonths.add(md.month);
        });
      });
      
      // Create a monthly_days array with all months and sum up days
      mergedMission.monthly_days = Array.from(uniqueMonths).map(month => {
        const totalDays = missions.reduce((sum, m) => {
          const monthData = m.monthly_days.find(monthItem => monthItem.month === month);
          return sum + (monthData?.days || 0);
        }, 0);
        
        return { month, days: totalDays };
      });
      
      return mergedMission;
    });
    
    // Separate missions by type
    const billableMissions = mergedMissions.filter(m => m.mission.type === 'billable');
    const internalMissions = mergedMissions.filter(m => m.mission.type === 'internal');
    const otherMissions = mergedMissions.filter(m => 
      m.mission.type !== 'billable' && m.mission.type !== 'internal'
    );
    
    // Further separate billable missions by status
    const billableSignedMissions = billableMissions.filter(m => m.status !== 'pipeline');
    const billablePipelineMissions = billableMissions.filter(m => m.status === 'pipeline');
    
    // Group billable signed missions by client
    const clientGroups: { [clientName: string]: ExtendedMissionConsultant[] } = {};
    billableSignedMissions.forEach(mission => {
      const clientName = mission.mission.client?.name || 'Sans client';
      if (!clientGroups[clientName]) {
        clientGroups[clientName] = [];
      }
      clientGroups[clientName].push(mission);
    });
    
    // Group billable pipeline missions by client
    const pipelineClientGroups: { [clientName: string]: ExtendedMissionConsultant[] } = {};
    billablePipelineMissions.forEach(mission => {
      const clientName = mission.mission.client?.name || 'Sans client';
      if (!pipelineClientGroups[clientName]) {
        pipelineClientGroups[clientName] = [];
      }
      pipelineClientGroups[clientName].push(mission);
    });
    
    // Flatten grouped billable missions
    const sortedBillableSignedMissions = Object.keys(clientGroups).sort().flatMap(client => clientGroups[client]);
    const sortedBillablePipelineMissions = Object.keys(pipelineClientGroups).sort().flatMap(client => pipelineClientGroups[client]);
    
    // Combine all missions in the desired order:
    // 1. Billable signed missions grouped by client
    // 2. Billable pipeline missions grouped by client
    // 3. Internal missions
    // 4. Other missions
    return [...sortedBillableSignedMissions, ...sortedBillablePipelineMissions, ...internalMissions, ...otherMissions];
  })();

  // Format absence dates for tooltip display
  const formatAbsenceDates = (absences: any[] | undefined, monthIndex: number) => {
    if (!absences || absences.length === 0) return "";
    
    const monthStr = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    const monthAbsences = absences.filter(absence => {
      // Generate dates list between start and end date
      const dates = [];
      const currentDate = new Date(absence.start_date);
      const endDate = new Date(absence.end_date);
      
      while (currentDate <= endDate) {
        dates.push(currentDate.toISOString().split('T')[0]);
        currentDate.setDate(currentDate.getDate() + 1);
      }
      
      // Check if any dates fall in the specified month
      return dates.some(date => date.startsWith(monthStr));
    });
    
    if (monthAbsences.length === 0) return "";
    
    // Get month name in French
    const monthNames = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
    const monthName = monthNames[monthIndex];
    
    return monthAbsences.map(absence => {
      // Replace holidays terminology with CP
      let absenceType = absence.type;
      if (absenceType === 'holidays_current_year' || absenceType === 'holidays_previous_year') {
        absenceType = 'CP' as any; // Type assertion to avoid type error
      }
      
      // Generate dates list between start and end date that fall in this month
      const dates = [];
      const currentDate = new Date(absence.start_date);
      const endDate = new Date(absence.end_date);
      
      while (currentDate <= endDate) {
        const dateStr = currentDate.toISOString().split('T')[0];
        if (dateStr.startsWith(monthStr)) {
          dates.push(dateStr);
        }
        currentDate.setDate(currentDate.getDate() + 1);
      }
      
      if (dates.length === 0) return "";
      
      // Extract day numbers and sort them
      const dayNumbers = dates.map(date => new Date(date).getDate()).sort((a, b) => a - b);
      
      // Check if this is a half day and get the indicator
      const halfDayInfo = absence.half_day ? (absence.half_day === 'morning' ? ' (matin)' : ' (après-midi)') : '';
      
      // For single-day absences with half-day info, display it differently
      if (dates.length === 1 && absence.half_day) {
        return `${absenceType}: ${dayNumbers[0]} ${monthName}${halfDayInfo}`;
      }
      
      // Find consecutive ranges in the sorted day numbers
      const ranges: [number, number][] = [];
      let rangeStart = dayNumbers[0];
      let rangeEnd = dayNumbers[0];
      
      for (let i = 1; i < dayNumbers.length; i++) {
        const current = dayNumbers[i];
        const previous = dayNumbers[i - 1];
        
        if (current === previous + 1) {
          // Continue the current range
          rangeEnd = current;
        } else {
          // End the current range and start a new one
          ranges.push([rangeStart, rangeEnd]);
          rangeStart = current;
          rangeEnd = current;
        }
      }
      
      // Add the last range
      ranges.push([rangeStart, rangeEnd]);
      
      // Format the ranges
      const formattedRanges = ranges.map(([start, end]) => {
        if (start === end) {
          return `${start} ${monthName}`;
        } else {
          return `Du ${start} au ${end} ${monthName}`;
        }
      });
      
      // Add half-day information only if it's a single day or the last day of the absence
      const lastDayOfAbsence = new Date(absence.end_date).getDate();
      const isLastDayInThisMonth = dayNumbers.includes(lastDayOfAbsence);
      
      // If the last day of the absence is in this month and it's a half day, mention it
      if (isLastDayInThisMonth && absence.half_day) {
        return `${absenceType}: ${formattedRanges.join(', ')}${halfDayInfo}`;
      }
      
      return `${absenceType}: ${formattedRanges.join(', ')}`;
    }).join('\n');
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-[95vw] md:max-w-[90vw] lg:max-w-[85vw] w-full">
        <DialogHeader>
          <DialogTitle className="text-xl">
            Détails - {consultant.full_name}
          </DialogTitle>
          <div className="flex flex-wrap gap-3 mt-2 text-xs">
            <div className="flex items-center gap-1">
              <span className="w-5 h-5 inline-flex items-center justify-center bg-purple-50 border border-purple-200 rounded-sm text-purple-600 text-[10px]">XX</span>
              <span>Pipeline</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="w-5 h-5 inline-flex items-center justify-center bg-blue-100 border border-blue-200 rounded-sm text-[10px]">XX</span>
              <span>Données CRA</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="w-5 h-5 inline-flex items-center justify-center border border-gray-200 rounded-sm text-[10px]">XX</span>
              <span>Jours prévus signés</span>
            </div>
          </div>
        </DialogHeader>
        
        <div className="mt-4 max-h-[70vh] overflow-x-auto overflow-y-auto">
          <table className="w-full text-xs min-w-max">
            <thead className="sticky top-0 bg-white">
              <tr className="border-b">
                <th className="text-left py-1.5 px-2.5 max-w-[220px]">Missions / Absences / Métriques</th>
                <th className="text-right py-1.5 px-2.5 whitespace-nowrap w-20">TJM</th>
                {months.map(month => (
                  <th key={month} className="text-right py-1 px-2 whitespace-nowrap w-16">{month}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* Add Absences row with tooltips */}
              <tr className="border-b bg-gray-50">
                <td className="py-1.5 px-2.5 font-medium max-w-[220px]">Absences</td>
                <td className="text-right py-1.5 px-2.5">-</td>
                {absenceDays.map((days, index) => {
                  const absencesTooltip = formatAbsenceDates(absences, index);
                  return (
                    <td key={index} className="text-right py-1 px-2" style={getFutureMonthStyle(index)}>
                      {days > 0 ? (
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="cursor-help">{days}</span>
                            </TooltipTrigger>
                            {absencesTooltip && (
                              <TooltipContent className="max-w-sm whitespace-pre-line">
                                {absencesTooltip}
                              </TooltipContent>
                            )}
                          </Tooltip>
                        </TooltipProvider>
                      ) : '-'}
                    </td>
                  );
                })}
              </tr>
              {sortedMissions.map((mission: ExtendedMissionConsultant) => {
                // Find any signed mission that matches this mission's ID
                const hasSignedMissionWithSameId = mission.status === 'pipeline' && 
                  consultant.missions.some(m => 
                    m.mission.id === mission.mission.id && 
                    m.status !== 'pipeline'
                  );
                
                // Find any pipeline mission that matches this mission's ID
                const pipelineMission = mission.status !== 'pipeline' 
                  ? consultant.missions.find(m => 
                      m.mission.id === mission.mission.id && 
                      m.status === 'pipeline'
                    )
                  : undefined;
                
                // Don't render pipeline missions that have signed counterparts - instead show pipeline days on the signed mission
                if (mission.status === 'pipeline' && hasSignedMissionWithSameId) {
                  return null;
                }
                
                return (
                <tr 
                  key={mission.id} 
                  className={`border-b hover:bg-gray-50 ${mission.status === 'pipeline' ? 'bg-purple-50' : ''}`}
                >
                  <td className="py-1.5 px-2.5 max-w-[220px] break-words">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-1">
                        <span className="truncate max-w-[160px]" title={mission.mission.label}>{mission.mission.label}</span>
                        <div className="flex gap-1 whitespace-nowrap">
                          {mission.status === 'pipeline' && (
                            <span className="px-1.5 py-0.5 text-[10px] font-medium rounded-full bg-purple-100 text-purple-800">
                              Pipeline
                            </span>
                          )}
                          <span className={`px-1.5 py-0.5 text-[10px] font-medium rounded-full ${
                            mission.mission.type === 'billable' 
                              ? 'bg-green-100 text-green-800' 
                              : 'bg-gray-100 text-gray-800'
                          }`}>
                            {mission.mission.type === 'billable' ? 'Facturable' : 'Interne'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="text-right py-1.5 px-2.5">
                    {(() => {
                      // Filtrer les mois avec TJM > 0
                      const validMonths = mission.monthly_days.filter(m => {
                        // Si TJM spécifique est défini, l'utiliser, sinon utiliser le TJM global
                        const tjm = m.tjm !== undefined ? m.tjm : mission.mission.tjm;
                        return tjm > 0 && m.days > 0;
                      });
                      
                      // Calculer le total des jours valides (avec TJM > 0)
                      const totalValidDays = validMonths.reduce((sum, m) => sum + (m.days || 0), 0);
                      
                      // Si aucun jour valide, retourner le TJM global
                      if (totalValidDays === 0) return `${mission.mission.tjm}€`;
                      
                      // Si des TJM spécifiques par mois existent dans monthly_days
                      if (mission.monthly_days.some(m => m.tjm)) {
                        // Calculer la somme pondérée avec seulement les mois valides
                        const weightedSum = validMonths.reduce((sum, m) => {
                          // Si TJM spécifique est défini, l'utiliser, sinon utiliser le TJM global
                          const tjm = m.tjm !== undefined ? m.tjm : mission.mission.tjm;
                          return sum + (tjm * m.days);
                        }, 0);
                        
                        // Calculer la moyenne pondérée et l'arrondir
                        const weightedAverage = Math.round(weightedSum / totalValidDays);
                        return `${weightedAverage}€`;
                      }
                      
                      // Si aucun TJM spécifique n'est défini, utiliser le TJM global
                      return `${mission.mission.tjm}€`;
                    })()}
                  </td>
                  {months.map((_, index) => {
                    const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
                    
                    // Get allocated days from the mission
                    const allocatedDays = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
                    
                    // Get pipeline days if available (from pipelineDays if it's a merged mission)
                    let pipelineDays = 0;
                    if (mission.pipelineDays) {
                      pipelineDays = mission.pipelineDays.find(md => md.month === monthStr)?.days || 0;
                    }
                    
                    // For CRA data display
                    const hasCraData = mission.mission?.id && reportedDays[mission.mission.id] && reportedDays[mission.mission.id][index] > 0;
                    const isPastMonthValue = isPastMonth(index);
                    const isCraData = isPastMonthValue && hasCraData && mission.status !== 'pipeline';
                    
                    // Determine what to display based on mission type and CRA data
                    let displayDays = allocatedDays;
                    if (mission.status === 'pipeline') {
                      // For pipeline missions, always use allocation
                      displayDays = allocatedDays;
                    } else if (isPastMonthValue && hasCraData) {
                      // For past months with CRA data, use reported days
                      displayDays = reportedDays[mission.mission.id][index];
                    }
                    
                    return (
                      <td key={monthStr} className={`text-right py-1 px-2`} style={getFutureMonthStyle(index)}>
                        {displayDays > 0 || pipelineDays > 0 ? (
                          <div className="flex justify-end items-center gap-1">
                            {displayDays > 0 && (
                              <span 
                                className={mission.status === 'pipeline' ? "text-purple-600 bg-purple-50 px-1 py-0.5 rounded" : isCraData ? "bg-blue-100 px-1 py-0.5 rounded" : ""}
                                title={isCraData ? "Jours issus du CRA" : mission.status === 'pipeline' ? "Pipeline" : "Jours prévus"}
                              >
                                {displayDays}
                              </span>
                            )}
                            {pipelineDays > 0 && (
                              <span 
                                className="text-purple-600 bg-purple-50 px-1 py-0.5 rounded"
                                title="Pipeline"
                              >
                                {pipelineDays}
                              </span>
                            )}
                          </div>
                        ) : '-'}
                      </td>
                    );
                  })}
                </tr>
              )})}
              
              {/* Metrics section with separator */}
              <tr className="border-b bg-blue-100">
                <td colSpan={14} className="py-1.5 px-2.5 font-semibold text-blue-800">Métriques</td>
              </tr>
              
              {/* Metrics rows */}
              <tr className="border-b hover:bg-gray-50">
                <td className="py-1.5 px-2.5 font-medium max-w-[220px]">Jours ouvrés</td>
                <td className="text-right py-1.5 px-2.5">-</td>
                {metrics.workingDays.map((days, i) => (
                  <td key={i} className="text-right py-1 px-2" style={getFutureMonthStyle(i)}>
                    {days}
                  </td>
                ))}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="py-1.5 px-2.5 font-medium max-w-[220px]">
                  <div className="flex items-center gap-2">
                    Jours déclarés
                    {enableTooltips ? (
                      <TooltipProvider delayDuration={500}>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button type="button" className="cursor-help">
                              <Info className="h-4 w-4 text-muted-foreground" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>Utilise les jours réels du CRA pour les mois passés, et les jours prévus pour les mois futurs.</p>
                            <p>Les jours en pipe sont exclus pour les mois passés mais inclus pour les mois futurs.</p>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    ) : (
                      <button type="button" className="cursor-help">
                        <Info className="h-4 w-4 text-muted-foreground" />
                      </button>
                    )}
                  </div>
                </td>
                <td className="text-right py-1.5 px-2.5">-</td>
                {metrics.totalDaysDeclared.map((days, i) => {
                  // Determine if this cell shows CRA data
                  const isPastMonthValue = isPastMonth(i);
                  const hasCraData = totalDaysDeclaredFromCra[i] > 0;
                  const isCraData = isPastMonthValue && hasCraData;
                  
                  return (
                    <td key={i} className="text-right py-1 px-2" style={getFutureMonthStyle(i)}>
                      <span 
                        className={isCraData ? "bg-blue-100 px-1 py-0.5 rounded" : ""}
                        title={isCraData ? "Valeur basée sur les données CRA" : undefined}
                      >
                        {days.toFixed(1)}
                      </span>
                    </td>
                  );
                })}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="py-1.5 px-2.5 font-medium max-w-[220px]">Jours facturés</td>
                <td className="text-right py-1.5 px-2.5">-</td>
                {metrics.totalDaysBilled.map((days, i) => {
                  // Determine if this cell shows CRA data
                  const isPastMonthValue = isPastMonth(i);
                  const hasCraData = isPastMonthValue && metrics.totalDaysBilled[i] > 0;
                  const isCraData = isPastMonthValue;
                  
                  return (
                    <td key={i} className="text-right py-1 px-2" style={getFutureMonthStyle(i)}>
                      <span 
                        className={isCraData ? "bg-blue-100 px-1 py-0.5 rounded" : ""}
                        title={isCraData ? "Valeur basée sur les données CRA" : undefined}
                      >
                        {days.toFixed(1)}
                      </span>
                    </td>
                  );
                })}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="py-1.5 px-2.5 font-medium max-w-[220px]">Absences</td>
                <td className="text-right py-1.5 px-2.5">-</td>
                {metrics.absenceDays.map((days, i) => {
                  const absencesTooltip = formatAbsenceDates(absences, i);
                  return (
                    <td key={i} className="text-right py-1 px-2" style={getFutureMonthStyle(i)}>
                      {days > 0 ? (
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="cursor-help">{days.toFixed(1)}</span>
                            </TooltipTrigger>
                            {absencesTooltip && (
                              <TooltipContent className="max-w-sm whitespace-pre-line">
                                {absencesTooltip}
                              </TooltipContent>
                            )}
                          </Tooltip>
                        </TooltipProvider>
                      ) : '-'}
                    </td>
                  );
                })}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="py-1.5 px-2.5 font-medium max-w-[220px]">
                  <div className="flex items-center gap-2">
                    Inter-contrat
                    {enableTooltips ? (
                      <TooltipProvider delayDuration={500}>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button type="button" className="cursor-help">
                              <Info className="h-4 w-4 text-muted-foreground" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>Une valeur négative indique une surcharge de travail (trop de jours planifiés par rapport aux jours ouvrés).</p>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    ) : (
                      <button type="button" className="cursor-help">
                        <Info className="h-4 w-4 text-muted-foreground" />
                      </button>
                    )}
                  </div>
                </td>
                <td className="text-right py-1.5 px-2.5">-</td>
                {metrics.intercontractDays.map((days, i) => (
                  <td key={i} className="text-right py-1 px-2" style={getFutureMonthStyle(i)}>
                    <span className={days < 0 ? "text-red-600 font-medium bg-red-50 px-1 py-0.5 rounded" : ""}>
                      {days.toFixed(1)}
                    </span>
                  </td>
                ))}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="py-1.5 px-2.5 font-medium max-w-[220px]">Taux de production</td>
                <td className="text-right py-1.5 px-2.5">-</td>
                {metrics.staffingRate.map((rate, i) => {
                  // Determine if this cell shows CRA data
                  const isPastMonthValue = isPastMonth(i);
                  const isCraData = isPastMonthValue;
                  
                  return (
                    <td key={i} className="text-right py-1 px-2" style={getFutureMonthStyle(i)}>
                      <span 
                        className={isCraData ? "bg-blue-100 px-1 py-0.5 rounded" : ""}
                        title={isCraData ? "Valeur basée sur les données CRA" : undefined}
                      >
                        {Math.min(rate, 100).toFixed(1)}%
                      </span>
                    </td>
                  );
                })}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="py-1.5 px-2.5 font-medium max-w-[220px]">Taux de facturation (hors pipe)</td>
                <td className="text-right py-1.5 px-2.5">-</td>
                {metrics.billingRateWithoutPipe.map((rate, i) => {
                  // Determine if this cell shows CRA data
                  const isPastMonthValue = isPastMonth(i);
                  const isCraData = isPastMonthValue;
                  
                  return (
                    <td key={i} className="text-right py-1 px-2" style={getFutureMonthStyle(i)}>
                      <span 
                        className={isCraData ? "bg-blue-100 px-1 py-0.5 rounded" : ""}
                        title={isCraData ? "Valeur basée sur les données CRA" : undefined}
                      >
                        {Math.min(rate, 100).toFixed(1)}%
                      </span>
                    </td>
                  );
                })}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="py-1.5 px-2.5 font-medium max-w-[220px]">Taux de facturation (avec pipe)</td>
                <td className="text-right py-1.5 px-2.5">-</td>
                {metrics.billingRateWithPipe.map((rate, i) => {
                  const isPastMonthValue = isPastMonth(i);
                  // Check if it's the current month or a future month
                  const isCurrentOrFutureMonth = (() => {
                    const currentDate = new Date();
                    return year === currentDate.getFullYear() && i >= currentDate.getMonth() ||
                          year > currentDate.getFullYear();
                  })();
                  const isCraData = isPastMonthValue && !isCurrentOrFutureMonth;
                  
                  return (
                    <td key={i} className={`text-right py-1 px-2`} style={getFutureMonthStyle(i)}>
                      <span 
                        className={isCraData ? "bg-blue-100 px-1 py-0.5 rounded" : ""}
                        title={isCraData ? "Valeur basée sur les données CRA" : undefined}
                      >
                        {Math.min(rate, 100).toFixed(1)}%
                      </span>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
} 
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";
import { ChevronUp, ChevronDown } from "lucide-react";

interface MissionConsultant {
  consultant: {
    id: string;
    team: string;
    cjm: number;
    first_name?: string;
    last_name?: string;
  };
  monthly_days: Array<{
    month: string;  // Format is "YYYY-MM"
    days: number;
    tjm: number;   // TJM value present in each monthly entry
  }>;
  status?: 'pipeline' | 'signed';
  mission?: {
    id: string;
    label: string;
    client?: {
      name: string;
      sector?: string;
    };
  };
}

interface Mission {
  id: string;
  label: string;
  start_date: string;
  total_budget: number;
  consultant_cost: number;
  status?: 'pipeline' | 'signed' | 'completed';
  client: {
    name: string;
  };
  mission_consultants: MissionConsultant[];
}

interface PipelineMission {
  id: string;
  name: string;
  months: {[key: string]: number};
}

interface AnalysesTableProps {
  selectedYear: number;
  selectedMonth: number | null;
  selectedTeam: string | null;
  searchQuery: string;
}

interface ConsultantRevenueItem {
  missionId: string;
  missionName: string;
  clientName: string;
  sector: string;
  revenue: number;
}

interface ConsultantRevenue {
  consultantId: string;
  consultantName: string;
  missions: ConsultantRevenueItem[];
  totalRevenue: number;
}

// Add the formatCurrency function near the top of the file
const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};

export function AnalysesTable({ selectedYear, selectedMonth, selectedTeam, searchQuery }: AnalysesTableProps) {
  const [activeTab, setActiveTab] = useState("rentabilite");
  const [selectedConsultant, setSelectedConsultant] = useState<ConsultantRevenue | null>(null);
  const [selectedMission, setSelectedMission] = useState<any | null>(null);
  const [missionConsultants, setMissionConsultants] = useState<any[]>([]);
  const [isLoadingConsultants, setIsLoadingConsultants] = useState(false);
  // Add sort state
  const [sortField, setSortField] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc' | 'none'>('none');
  
  // Get teams data first
  const { data: teams } = useQuery({
    queryKey: ['teams'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('teams')
        .select('id, name')
        .order('name');
      
      if (error) throw error;
      return data;
    }
  });

  // Get selected team name
  const selectedTeamName = teams?.find(t => t.id === selectedTeam)?.name?.toLowerCase();

  const { data: missions } = useQuery({
    queryKey: ["missions-analyses", selectedYear, selectedMonth, selectedTeam, searchQuery],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('missions')
        .select(`
          id,
          label,
          start_date,
          total_budget,
          consultant_cost,
          client:clients (
            name
          ),
          mission_consultants!inner (
            consultant:profiles!inner (
              id,
              team,
              cjm
            ),
            monthly_days,
            status
          )
        `)
        .gte('start_date', `${selectedYear}-01-01`)
        .lt('start_date', `${selectedYear + 1}-01-01`)
        .ilike('label', `%${searchQuery}%`)
        .eq(selectedTeam ? 'mission_consultants.consultant.team' : '', selectedTeamName || '')
        .order('label') as { data: Mission[] | null; error: any };

      if (error) throw error;

      // Filter and transform missions
      return data?.map(mission => {
        // Calculate total days and cost for each consultant
        const consultantCosts = mission.mission_consultants.map(mc => {
          const monthlyDays = mc.monthly_days || [];
          const totalDays = monthlyDays.reduce((sum, md) => sum + (md.days || 0), 0);
          return {
            days: totalDays,
            cost: totalDays * (mc.consultant.cjm || 0)
          };
        });

        // Sum up all consultant costs
        const totalCost = consultantCosts.reduce((sum, cc) => sum + cc.cost, 0);

        return {
          id: mission.id,
          name: mission.label,
          budgetConsultant: mission.total_budget,
          costConsultant: totalCost,
          rentaConsultant: `${(mission.total_budget - totalCost).toLocaleString()}€ (${mission.total_budget ? ((mission.total_budget - totalCost) / mission.total_budget * 100).toFixed(0) : 0}%)`,
          budgetCR: 0,
          costCR: 0,
          rentaCR: '0%',
          rentaGlobale: '0%'
        };
      }) || [];
    }
  });

  const { data: pipelineMissions } = useQuery({
    queryKey: ["pipe-missions-analyses", selectedYear, selectedTeam, searchQuery],
    queryFn: async () => {
      // Start by fetching missions with less restrictive conditions
      let query = supabase
        .from('missions')
        .select(`
          id,
          label,
          status,
          mission_consultants (
            id,
            consultant:profiles (
              id,
              team,
              cjm
            ),
            monthly_days,
            status
          )
        `)
        .gte('start_date', `${selectedYear}-01-01`)
        .lt('start_date', `${selectedYear + 1}-01-01`)
        .ilike('label', `%${searchQuery}%`)
        .order('label');
      
      // Apply team filter only if a team is selected
      if (selectedTeam && selectedTeamName) {
        // Use OR condition to get either team match or no team specified
        query = query.or(`mission_consultants.consultant.team.eq.${selectedTeamName},mission_consultants.consultant.team.is.null`);
      }
      
      const { data: allMissionsData, error: allMissionsError } = await query;
      
      if (allMissionsError) {
        console.error("Missions query error:", allMissionsError);
        throw allMissionsError;
      }
      
      // Debug logging
      console.log(`Total missions found: ${allMissionsData?.length || 0}`);
      
      // Filter for missions with pipeline status or at least one pipeline consultant
      const filteredMissions = allMissionsData?.filter(mission => {
        // Check if mission has pipeline status or has at least one consultant with pipeline status
        return mission.status === 'pipeline' || 
               mission.mission_consultants.some(mc => mc.status === 'pipeline');
      });
      
      console.log(`After filtering, pipeline missions count: ${filteredMissions?.length || 0}`);
      
      // Log detailed data for debugging
      if (filteredMissions && filteredMissions.length > 0) {
        // Log sample mission data
        const sampleMission = filteredMissions[0];
        console.log(`Sample mission: ${sampleMission.label}, status: ${sampleMission.status}`);
        console.log(`Mission consultants count: ${sampleMission.mission_consultants.length}`);
        
        // Log pipeline consultants for this mission
        const pipelineConsultants = sampleMission.mission_consultants.filter(mc => mc.status === 'pipeline');
        console.log(`Pipeline consultants for this mission: ${pipelineConsultants.length}`);
        
        // Log monthly days data for first pipeline consultant if available
        if (pipelineConsultants.length > 0 && pipelineConsultants[0].monthly_days?.length > 0) {
          console.log('Sample monthly_days data:', JSON.stringify(pipelineConsultants[0].monthly_days, null, 2));
        } else {
          console.log('No monthly_days data found for pipeline consultants');
        }
      }
      
      // Transform data to match the expected format for the Pipe table
      return filteredMissions?.map(mission => {
        const monthValues: {[key: string]: number} = {};
        
        // Initialize all months with 0
        for (let i = 0; i < 12; i++) {
          monthValues[i.toString()] = 0;
        }
        
        // Count pipeline consultants for logging
        const pipelineConsultantsCount = mission.mission_consultants.filter(mc => mc.status === 'pipeline').length;
        if (pipelineConsultantsCount > 0) {
          console.log(`Processing mission "${mission.label}" with ${pipelineConsultantsCount} pipeline consultants`);
        }
        
        // Sum up monetary values (tjm * days) for each month from all consultants with pipeline status
        mission.mission_consultants.forEach(mc => {
          // Only process consultants with pipeline status
          if (mc.status === 'pipeline') {
            // Log consultant data for debugging
            console.log(`Processing consultant with ${mc.monthly_days?.length || 0} monthly entries`);
            
            // Process monthly days entries
            (mc.monthly_days || []).forEach(md => {
              // Ensure we're working with the correct year
              if (typeof md.month === 'string' && md.month.startsWith(`${selectedYear}-`)) {
                // Extract just the month part and convert to 0-based index (e.g., "2025-01" -> 0 for January)
                const monthStr = md.month.split('-')[1];
                const monthIndex = parseInt(monthStr) - 1; 
                
                // Get the tjm and days values
                const tjm = md.tjm || 0;
                const days = md.days || 0;
                
                // Calculate financial value only if both tjm and days have values
                if (!isNaN(monthIndex) && monthIndex >= 0 && monthIndex < 12 && tjm > 0 && days > 0) {
                  const amount = days * tjm;
                  monthValues[monthIndex.toString()] += amount;
                  
                  // Log for debugging when we have actual values
                  console.log(`Month ${monthStr}: ${days} days × ${tjm}€ = ${amount}€`);
                }
              }
            });
          }
        });
        
        return {
          id: mission.id,
          name: mission.label,
          months: monthValues
        };
      }) || [];
    }
  });

  // New query for consultant revenue data
  const { data: consultantRevenueData } = useQuery({
    queryKey: ["consultant-revenue", selectedYear, selectedTeam, searchQuery],
    queryFn: async () => {
      console.log("Starting to fetch consultant revenue data for year:", selectedYear);
      if (selectedTeam) {
        console.log("Filtering by team:", selectedTeam, "Team name:", selectedTeamName);
      }
      
      // Fetch all mission consultants with related mission and client data
      const { data: missionConsultantsData, error } = await supabase
        .from('mission_consultants')
        .select(`
          id,
          consultant:profiles!inner (
            id,
            team,
            cjm,
            full_name
          ),
          monthly_days,
          status,
          mission:missions (
            id,
            label,
            start_date,
            client:clients (
              name,
              sector
            )
          )
        `)
        .eq('status', 'signed')
        .order('id');
      
      if (error) {
        console.error("Error fetching consultant revenue data:", error);
        throw error;
      }
      
      // Filter for missions from the selected year after fetching
      const filteredData = missionConsultantsData?.filter(item => {
        // Handle missing mission data
        if (!item.mission) return false;
        
        // Since item.mission might be an array (due to Supabase query structure),
        // we need to check if it's an array or a single object
        const mission = Array.isArray(item.mission) ? item.mission[0] : item.mission;
        
        // Skip if no start_date
        if (!mission?.start_date) return false;
        
        // Extract year from start_date
        const startYear = new Date(mission.start_date).getFullYear();
        return startYear === selectedYear;
      });
      
      // Debug - log the raw data
      console.log("Filtered mission consultant entries:", filteredData);
      console.log(`Fetched ${missionConsultantsData?.length || 0} mission consultant entries, filtered to ${filteredData?.length || 0}`);
      
      // Group by consultant
      const consultantMap = new Map<string, ConsultantRevenue>();
      
      let entriesProcessed = 0;
      let entriesWithMatchingYear = 0;
      let entriesWithRevenue = 0;
      
      // Use a type assertion to help TypeScript understand the structure
      filteredData?.forEach((mcData: any) => {
        entriesProcessed++;
        
        const consultant = mcData.consultant;
        const mission = mcData.mission;
        const monthly_days = mcData.monthly_days || [];
        const status = mcData.status;
        
        if (!consultant || !mission) {
          console.log("Skipping entry - missing consultant or mission data");
          return;
        }
        
        // Only process entries for the selected year
        const yearMonthDays = monthly_days.filter((md: any) => {
          const isMatchingYear = md.month && md.month.startsWith(`${selectedYear}-`);
          if (isMatchingYear) {
            console.log(`Matching month entry for ${consultant.full_name}:`, md);
          }
          return isMatchingYear;
        });
        
        if (yearMonthDays.length === 0) {
          console.log(`Skipping consultant ${consultant.full_name} - no entries for selected year ${selectedYear}`);
          return;
        }
        
        entriesWithMatchingYear++;
        console.log(`Found ${yearMonthDays.length} entries for year ${selectedYear} for consultant ${consultant.full_name}`);
        
        const consultantId = consultant.id;
        const consultantName = consultant.full_name || 'Unknown';
        
        // Calculate revenue for this mission
        const revenue = yearMonthDays.reduce((sum: number, md: any) => {
          const days = typeof md.days === 'number' ? md.days : 0;
          const tjm = typeof md.tjm === 'number' ? md.tjm : 0;
          
          if (days <= 0) {
            console.log(`Invalid days value for ${consultantName}:`, md.days);
          }
          
          if (tjm <= 0) {
            console.log(`Invalid tjm value for ${consultantName}:`, md.tjm);
          }
          
          const entryRevenue = days * tjm;
          console.log(`Revenue calculation: ${days} days × ${tjm}€ = ${entryRevenue}€`);
          
          return sum + entryRevenue;
        }, 0);
        
        console.log(`Calculated revenue for ${consultantName} on mission ${mission.label}: ${revenue}`);
        
        // Skip if no revenue
        if (revenue <= 0) {
          console.log(`Skipping - zero or negative revenue for ${consultantName}`);
          return;
        }
        
        entriesWithRevenue++;
        
        if (!consultantMap.has(consultantId)) {
          consultantMap.set(consultantId, {
            consultantId,
            consultantName,
            missions: [],
            totalRevenue: 0
          });
        }
        
        const consultantData = consultantMap.get(consultantId)!;
        
        // Add mission data
        consultantData.missions.push({
          missionId: mission.id,
          missionName: mission.label,
          clientName: mission.client?.name || 'N/A',
          sector: mission.client?.sector || 'N/A',
          revenue
        });
        
        // Update total revenue
        consultantData.totalRevenue += revenue;
      });
      
      console.log(`Processing summary:
        - Total entries: ${entriesProcessed}
        - Entries with matching year: ${entriesWithMatchingYear}
        - Entries with revenue > 0: ${entriesWithRevenue}
        - Unique consultants with revenue: ${consultantMap.size}
      `);
      
      // Convert map to array and sort by consultant name
      const result = Array.from(consultantMap.values())
        .sort((a, b) => a.consultantName.localeCompare(b.consultantName))
        .map(consultant => {
          // Sort missions by revenue (highest first)
          consultant.missions.sort((a, b) => b.revenue - a.revenue);
          return consultant;
        });
      
      console.log("Final processed consultant revenue data:", result);
      
      // If no data was found, add a dummy consultant for troubleshooting
      if (result.length === 0) {
        console.log("No consultant revenue data found - adding dummy data for troubleshooting");
        return [{
          consultantId: 'dummy-id',
          consultantName: 'Test Consultant',
          missions: [{
            missionId: 'test-mission',
            missionName: 'Test Mission',
            clientName: 'Test Client',
            sector: 'Test Sector',
            revenue: 50000
          }],
          totalRevenue: 50000
        }];
      }
      
      return result;
    }
  });

  // Add a new query for project budgets data with loading state
  const { data: missionBudgets, isLoading: isLoadingMissionBudgets } = useQuery({
    queryKey: ["mission-budgets", selectedYear, selectedMonth, selectedTeam, searchQuery],
    queryFn: async () => {
      console.log("Fetching mission budgets data for year:", selectedYear, "month:", selectedMonth);
      
      // First fetch missions with their consultants
      let missionsQuery = supabase
        .from('missions')
        .select(`
          id,
          label,
          start_date,
          total_budget,
          consultant_cost,
          client:clients (
            name
          ),
          mission_consultants (
            consultant:profiles (
              id,
              team,
              cjm,
              full_name
            ),
            monthly_days,
            status
          )
        `)
        .gte('start_date', `${selectedYear}-01-01`)
        .lt('start_date', `${selectedYear + 1}-01-01`)
        .ilike('label', `%${searchQuery}%`)
        .eq(selectedTeam ? 'mission_consultants.consultant.team' : '', selectedTeamName || '')
        .order('label');
      
      const { data: missionsData, error: missionsError } = await missionsQuery;
      
      if (missionsError) {
        console.error("Error fetching mission budgets data:", missionsError);
        throw missionsError;
      }

      // Now fetch CRA data for these missions
      let craQuery = supabase
        .from('cra')
        .select(`
          id,
          mission_id,
          user_id,
          days_values
        `)
        .in('mission_id', missionsData?.map(m => m.id) || []);
      
      const { data: craData, error: craError } = await craQuery;
      
      if (craError) {
        console.error("Error fetching CRA data:", craError);
        throw craError;
      }
      
      // Process and transform the data
      console.log(`Calculating mission budgets for year=${selectedYear}, month=${selectedMonth}`);
      return missionsData?.map(mission => {
        console.log(`Processing mission ${mission.label}, consultants count: ${mission.mission_consultants.length}`);
        // Calculate totals for consultants
        let plannedBudget = 0;
        
        // Calculate planned days from monthly_days in mission_consultants
        let plannedDays = 0;
        
        mission.mission_consultants.forEach(mc => {
          // Ensure that consultant is properly accessed using type assertion
          const consultant = mc.consultant as any || {};
          const cjm = consultant.cjm || 0;
          
          if (mc.monthly_days && Array.isArray(mc.monthly_days)) {
            // Get the monthly days for the selected period
            const filteredMonthlyDays = mc.monthly_days.filter(md => {
              // First check if the year matches
              const yearMatches = md.month && md.month.startsWith(`${selectedYear}-`);
              if (!yearMatches) return false;
              
              // If no specific month is selected, include all months in the selected year
              if (selectedMonth === null) {
                console.log(`Including month ${md.month} (all months for year ${selectedYear})`);
                return true;
              }
              
              // COMPENSATE FOR THE MONTH OFFSET
              // When user selects March (3), we need to compare with April (4) to show March data
              const nextMonth = selectedMonth + 1;
              const monthStr = nextMonth > 12 
                ? String(1).padStart(2, '0') // Handle December (wrap to January)
                : String(nextMonth).padStart(2, '0');
              const yearToUse = nextMonth > 12 ? selectedYear + 1 : selectedYear;
              const expectedMonthPattern = `${yearToUse}-${monthStr}`;
              const monthMatches = md.month === expectedMonthPattern;
              
              console.log(`Filtering monthly_days: month=${md.month}, expected=${expectedMonthPattern}, matches=${monthMatches}`);
              return monthMatches;
            });
            
            console.log(`Filtered monthly days for ${mission.label}:`, filteredMonthlyDays);

            // Calculate planned days and budget directly from monthly_days
            filteredMonthlyDays.forEach(md => {
              // Get days value from monthly records
              if (md.days && typeof md.days === 'number') {
                plannedDays += md.days;
                
                // Use the TJM as is, not falling back to CJM even when TJM is 0
                // This ensures that both display and calculations use the same TJM value
                if (md.tjm !== undefined) {
                  plannedBudget += md.days * md.tjm;
                  console.log(`Mission ${mission.label}: Using TJM ${md.tjm} for ${md.days} days`);
                } else {
                  // Only fall back to CJM if TJM is completely missing
                  plannedBudget += md.days * cjm;
                  console.log(`Mission ${mission.label}: Using CJM ${cjm} for ${md.days} days (TJM was undefined)`);
                }
              }
            });
          }
        });
        
        // Calculate actual days from CRA days_values
        const missionCraEntries = craData?.filter(cra => cra.mission_id === mission.id) || [];
        let actualDays = 0;
        let actualBudget = 0;
        
        mission.mission_consultants.forEach(mc => {
          // Ensure that consultant is properly accessed using type assertion
          const consultant = mc.consultant as any || {};
          const cjm = consultant.cjm || 0;
          
          // Find CRA entries for this consultant
          const consultantCraEntries = missionCraEntries.filter(cra => cra.user_id === consultant.id);
          let consultantActualDays = 0;
          
          consultantCraEntries.forEach(cra => {
            // Add this log to see all the CRA data
            console.log(`CRA data for consultant ${consultant.id}:`, JSON.stringify(cra.days_values));
            
            if (cra.days_values && typeof cra.days_values === 'object') {
              Object.entries(cra.days_values).forEach(([dateStr, value]) => {
                if (dateStr.startsWith(`${selectedYear}-`)) {
                  // Extract month correctly from the date string (e.g., "2025-02-24" → "02" for February)
                  const dateParts = dateStr.split('-');
                  if (dateParts.length >= 2) {
                    const monthFromDate = dateParts[1]; // This is already padded with leading zero if needed
                    const monthNumber = parseInt(monthFromDate, 10);
                    
                    // IMPORTANT DEBUG INFO
                    console.log(`DEBUG DATE: ${dateStr}, extracted month: ${monthFromDate}, selectedMonth: ${selectedMonth}`);
                    
                    // COMPENSATE FOR THE MONTH OFFSET
                    // When user selects March (3), we need to compare with March (3) + 1 = April (4)
                    let monthMatches;
                    
                    if (selectedMonth === null) {
                      // Include all months when no month is selected
                      monthMatches = true;
                    } else {
                      // Calculate the next month after the selected month
                      const nextMonth = selectedMonth + 1 > 12 ? 1 : selectedMonth + 1;
                      
                      // Check if date month matches the next month
                      monthMatches = monthNumber === nextMonth;
                      
                      // Handle year boundary for December
                      if (selectedMonth === 12 && monthNumber === 1) {
                        // Check if the year is also the next year
                        const yearFromDate = parseInt(dateParts[0], 10);
                        monthMatches = yearFromDate === selectedYear + 1;
                      }
                    }
                    
                    console.log(`Month comparison: Date=${dateStr}, Month=${monthNumber}, Selected=${selectedMonth}, NextMonth=${selectedMonth + 1}, Matches=${monthMatches}`);
                    
                    if (monthMatches && typeof value === 'number') {
                      consultantActualDays += value;
                      console.log(`✅ ADDING ${value} from date ${dateStr}`);
                    } else {
                      console.log(`❌ SKIPPING date ${dateStr} - month doesn't match`);
                    }
                  }
                }
              });
            }
          });
          
          // Add to actual days and budget
          actualDays += consultantActualDays;
          
          // Instead of CJM, get the TJM to use for actual budget calculation
          // Find the monthly record for this month to get the TJM
          let tjmToUse = cjm; // Default to CJM if no monthly entry is found
          
          if (mc.monthly_days && Array.isArray(mc.monthly_days)) {
            // Use the same filtering logic as for planned days
            const filteredMonthlyDays = mc.monthly_days.filter(md => {
              if (!md.month || !md.month.startsWith(`${selectedYear}-`)) return false;
              
              if (selectedMonth === null) return true;
              
              const nextMonth = selectedMonth + 1;
              const monthStr = nextMonth > 12 
                ? String(1).padStart(2, '0')
                : String(nextMonth).padStart(2, '0');
              const yearToUse = nextMonth > 12 ? selectedYear + 1 : selectedYear;
              const expectedMonthPattern = `${yearToUse}-${monthStr}`;
              return md.month === expectedMonthPattern;
            });
            
            // If we found a monthly entry for this month, use its TJM
            if (filteredMonthlyDays.length > 0 && 'tjm' in filteredMonthlyDays[0]) {
              tjmToUse = filteredMonthlyDays[0].tjm;
            }
          }
          
          // Use consultant's TJM for budget calculation
          actualBudget += consultantActualDays * tjmToUse;
          console.log(`Mission ${mission.label}: Actual budget for consultant: ${consultantActualDays} days × ${tjmToUse} = ${consultantActualDays * tjmToUse}`);
        });
        
        // Round to 1 decimal place
        plannedDays = parseFloat(plannedDays.toFixed(1));
        actualDays = parseFloat(actualDays.toFixed(1));
        
        return {
          id: mission.id,
          name: mission.label,
          budgetConsultantPrev: plannedBudget,
          budgetConsultantReel: actualBudget,
          deltaBudget: plannedBudget - actualBudget,
          joursConsultantPrev: plannedDays,
          joursConsultantReel: actualDays,
          deltaJours: parseFloat((plannedDays - actualDays).toFixed(1))
        };
      }) || [];
    }
  });

  // Update fetchMissionDetails to include loading state
  const fetchMissionDetails = async (missionId: string) => {
    console.log(`Fetching mission details for ID: ${missionId}, year=${selectedYear}, month=${selectedMonth}`);
    setIsLoadingConsultants(true);
    
    try {
      // First, fetch mission data with consultants
      const { data: missionData, error: missionError } = await supabase
        .from('missions')
        .select(`
          id,
          label,
          mission_consultants (
            id,
            consultant:profiles (
              id,
              full_name,
              team,
              cjm
            ),
            monthly_days,
            status
          )
        `)
        .eq('id', missionId)
        .single();
      
      if (missionError) {
        console.error("Error fetching mission details:", missionError);
        setIsLoadingConsultants(false);
        return;
      }
      
      // Then fetch CRA data for this mission
      const { data: craData, error: craError } = await supabase
        .from('cra')
        .select(`
          id,
          mission_id,
          user_id,
          days_values
        `)
        .eq('mission_id', missionId);
      
      if (craError) {
        console.error("Error fetching CRA data:", craError);
        setIsLoadingConsultants(false);
        return;
      }
      
      // Process consultant data
      const consultantData = missionData.mission_consultants.map((mc: any) => {
        const consultant = mc.consultant;
        const monthlyDays = mc.monthly_days || [];
        const cjm = consultant.cjm || 0;
        
        console.log(`Processing consultant ${consultant.full_name}, CJM: ${cjm}, monthly_days count: ${monthlyDays.length}`);
        if (monthlyDays.length > 0) {
          console.log('Monthly days data:', JSON.stringify(monthlyDays));
        }
        
        // Calculate planned days from monthly_days
        let plannedDays = 0;
        let plannedBudget = 0;
        
        // Only consider records for the selected year and month if specified
        const filteredMonthlyDays = monthlyDays.filter((md: any) => {
          // First check if the year matches
          const yearMatches = md.month && md.month.startsWith(`${selectedYear}-`);
          if (!yearMatches) return false;
          
          // If no specific month is selected, include all months in the selected year
          if (selectedMonth === null) {
            console.log(`Including month ${md.month} (all months for year ${selectedYear})`);
            return true;
          }
          
          // COMPENSATE FOR THE MONTH OFFSET
          // When user selects March (3), we need to compare with April (4) to show March data
          const nextMonth = selectedMonth + 1;
          const monthStr = nextMonth > 12 
            ? String(1).padStart(2, '0') // Handle December (wrap to January)
            : String(nextMonth).padStart(2, '0');
          const yearToUse = nextMonth > 12 ? selectedYear + 1 : selectedYear;
          const expectedMonthPattern = `${yearToUse}-${monthStr}`;
          const monthMatches = md.month === expectedMonthPattern;
          
          console.log(`Filtering monthly_days in details: month=${md.month}, expected=${expectedMonthPattern}, matches=${monthMatches}`);
          return monthMatches;
        });
        
        console.log(`Filtered monthly days for consultant ${consultant.full_name}:`, filteredMonthlyDays);
        
        // Get the TJM to display - use the first monthly_days entry's TJM
        // This will be the TJM in monthly_days even if it's 0
        let displayTjm = filteredMonthlyDays.length > 0 && 'tjm' in filteredMonthlyDays[0] 
          ? filteredMonthlyDays[0].tjm 
          : cjm;
          
        console.log(`Display TJM for ${consultant.full_name}: ${displayTjm}`);
        
        // Calculate planned days and budget from monthly_days
        filteredMonthlyDays.forEach((md: any) => {
          const days = typeof md.days === 'number' ? md.days : 0;
          plannedDays += days;
          
          // Use the TJM as is, not falling back to CJM even when TJM is 0
          // This ensures that both display and calculations use the same TJM value
          if (md.tjm !== undefined) {
            plannedBudget += days * md.tjm;
            console.log(`Using TJM from monthly_days: ${md.tjm} for ${days} days`);
          } else {
            // Only fall back to CJM if TJM is completely missing
            plannedBudget += days * cjm;
            console.log(`Using CJM: ${cjm} for ${days} days (TJM was undefined)`);
          }
        });
        
        // Calculate actual days from CRA data
        const consultantCraEntries = craData?.filter((cra: any) => cra.user_id === consultant.id) || [];
        let actualDays = 0;
        
        consultantCraEntries.forEach((cra: any) => {
          // Add this log to see all the CRA data
          console.log(`CRA data for consultant ${consultant.full_name}:`, JSON.stringify(cra.days_values));
          
          if (cra.days_values && typeof cra.days_values === 'object') {
            Object.entries(cra.days_values).forEach(([dateStr, value]) => {
              if (dateStr.startsWith(`${selectedYear}-`)) {
                // Extract month correctly from the date string (e.g., "2025-02-24" → "02" for February)
                const dateParts = dateStr.split('-');
                if (dateParts.length >= 2) {
                  const monthFromDate = dateParts[1]; // This is already padded with leading zero if needed
                  const monthNumber = parseInt(monthFromDate, 10);
                  
                  // IMPORTANT DEBUG INFO
                  console.log(`DETAIL DEBUG DATE: ${dateStr}, extracted month: ${monthFromDate}, selectedMonth: ${selectedMonth}`);
                  
                  // COMPENSATE FOR THE MONTH OFFSET
                  // When user selects March (3), we need to compare with March (3) + 1 = April (4)
                  let monthMatches;
                  
                  if (selectedMonth === null) {
                    // Include all months when no month is selected
                    monthMatches = true;
                  } else {
                    // Calculate the next month after the selected month
                    const nextMonth = selectedMonth + 1 > 12 ? 1 : selectedMonth + 1;
                    
                    // Check if date month matches the next month
                    monthMatches = monthNumber === nextMonth;
                    
                    // Handle year boundary for December
                    if (selectedMonth === 12 && monthNumber === 1) {
                      // Check if the year is also the next year
                      const yearFromDate = parseInt(dateParts[0], 10);
                      monthMatches = yearFromDate === selectedYear + 1;
                    }
                  }
                  
                  console.log(`Detail month comparison: Date=${dateStr}, Month=${monthNumber}, Selected=${selectedMonth}, NextMonth=${selectedMonth + 1}, Matches=${monthMatches}`);
                  
                  if (monthMatches && typeof value === 'number') {
                    actualDays += value;
                    console.log(`✅ DETAIL ADDING ${value} from date ${dateStr}`);
                  } else {
                    console.log(`❌ DETAIL SKIPPING date ${dateStr} - month doesn't match`);
                  }
                }
              }
            });
          }
        });
        
        // Round days to 1 decimal place
        plannedDays = parseFloat(plannedDays.toFixed(1));
        actualDays = parseFloat(actualDays.toFixed(1));
        
        // Calculate actual budget using the same TJM as display TJM instead of CJM
        // This ensures consistency between displayed values and calculations
        const actualBudget = actualDays * displayTjm;
        console.log(`Actual budget calculation for ${consultant.full_name}: ${actualDays} days × ${displayTjm} = ${actualBudget}`);
        
        return {
          id: consultant.id,
          name: consultant.full_name || 'Consultant',
          team: consultant.team || 'N/A',
          tjm: displayTjm,  // Display the TJM from monthly_days, even if it's 0
          plannedDays: plannedDays,
          actualDays: actualDays,
          plannedBudget: plannedBudget,
          actualBudget: actualBudget,
        };
      });
      
      setMissionConsultants(consultantData);
    } catch (error) {
      console.error("Error processing mission details:", error);
    } finally {
      setIsLoadingConsultants(false);
    }
  };
  
  // Call fetchMissionDetails when a mission is selected
  useEffect(() => {
    if (selectedMission) {
      fetchMissionDetails(selectedMission.id);
    } else {
      setMissionConsultants([]);
    }
  }, [selectedMission, selectedYear]);

  // Function to handle column sorting
  const handleSort = (field: string) => {
    if (sortField === field) {
      // Cycle through sort states: desc → asc → none
      if (sortDirection === 'desc') {
        setSortDirection('asc');
      } else if (sortDirection === 'asc') {
        setSortDirection('none');
        setSortField(null);
      }
    } else {
      // New field, start with descending
      setSortField(field);
      setSortDirection('desc');
    }
  };

  // Function to get sorted mission budgets
  const getSortedMissionBudgets = () => {
    if (!missionBudgets || !sortField || sortDirection === 'none') return missionBudgets;
    
    return [...missionBudgets].sort((a, b) => {
      // Type the comparison based on field
      let valueA = a[sortField as keyof typeof a];
      let valueB = b[sortField as keyof typeof b];
      
      // Handle string vs number comparison
      if (typeof valueA === 'string' && typeof valueB === 'string') {
        return sortDirection === 'asc' 
          ? valueA.localeCompare(valueB) 
          : valueB.localeCompare(valueA);
      } else {
        // For numbers or other types
        if (sortDirection === 'asc') {
          return (valueA < valueB) ? -1 : (valueA > valueB) ? 1 : 0;
        } else {
          return (valueA > valueB) ? -1 : (valueA < valueB) ? 1 : 0;
        }
      }
    });
  };

  // Create a reusable sortable table header component
  const SortableTableHeader = ({ field, children }: { field: string, children: React.ReactNode }) => {
    const isActive = sortField === field;
    return (
      <TableHead 
        className={`text-right cursor-pointer ${isActive ? 'text-primary' : ''}`}
        onClick={() => handleSort(field)}
      >
        <div className="flex items-center justify-end gap-1">
          {children}
          <div className="flex flex-col">
            {isActive ? (
              sortDirection === 'asc' ? 
                <ChevronUp className="h-4 w-4" /> : 
                <ChevronDown className="h-4 w-4" />
            ) : (
              <>
                <ChevronUp className="h-2 w-2 -mb-0.5 text-gray-400" />
                <ChevronDown className="h-2 w-2 text-gray-400" />
              </>
            )}
          </div>
        </div>
      </TableHead>
    );
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case 'rentabilite':
        return (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mission</TableHead>
                <TableHead className="text-right">Budget CLT</TableHead>
                <TableHead className="text-right">Coût CLT</TableHead>
                <TableHead className="text-right">Renta. CLT</TableHead>
                <TableHead className="text-right">Budget CR</TableHead>
                <TableHead className="text-right">Coût CR</TableHead>
                <TableHead className="text-right">Renta. CR</TableHead>
                <TableHead className="text-right">Renta. globale</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {missions?.map((mission) => (
                <TableRow key={mission.id}>
                  <TableCell>{mission.name}</TableCell>
                  <TableCell className="text-right">{mission.budgetConsultant}</TableCell>
                  <TableCell className="text-right">{mission.costConsultant}</TableCell>
                  <TableCell className="text-right">{mission.rentaConsultant}</TableCell>
                  <TableCell className="text-right">{mission.budgetCR}</TableCell>
                  <TableCell className="text-right">{mission.costCR}</TableCell>
                  <TableCell className="text-right">{mission.rentaCR}</TableCell>
                  <TableCell className="text-right">{mission.rentaGlobale}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        );
      
      case 'pipe':
        return (
          <Table className="text-xs">
            <TableHeader>
              <TableRow className="h-8">
                <TableHead className="w-[180px]">Mission</TableHead>
                <TableHead className="text-right w-16">Janvier</TableHead>
                <TableHead className="text-right w-16">Février</TableHead>
                <TableHead className="text-right w-16">Mars</TableHead>
                <TableHead className="text-right w-16">Avril</TableHead>
                <TableHead className="text-right w-16">Mai</TableHead>
                <TableHead className="text-right w-16">Juin</TableHead>
                <TableHead className="text-right w-16">Juillet</TableHead>
                <TableHead className="text-right w-16">Août</TableHead>
                <TableHead className="text-right w-16">Sept.</TableHead>
                <TableHead className="text-right w-16">Octobre</TableHead>
                <TableHead className="text-right w-16">Nov.</TableHead>
                <TableHead className="text-right w-16">Déc.</TableHead>
                <TableHead className="text-right w-20">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pipelineMissions?.map((mission) => {
                // Calculate total for this mission
                const missionTotal = Object.values(mission.months).reduce((sum, value) => sum + (value || 0), 0);
                
                return (
                  <TableRow key={mission.id} className="h-7">
                    <TableCell className="font-medium">{mission.name}</TableCell>
                    <TableCell className="text-right">{(mission.months["0"] ? (mission.months["0"] / 1000).toFixed(1) : 0)}k€</TableCell>
                    <TableCell className="text-right">{(mission.months["1"] ? (mission.months["1"] / 1000).toFixed(1) : 0)}k€</TableCell>
                    <TableCell className="text-right">{(mission.months["2"] ? (mission.months["2"] / 1000).toFixed(1) : 0)}k€</TableCell>
                    <TableCell className="text-right">{(mission.months["3"] ? (mission.months["3"] / 1000).toFixed(1) : 0)}k€</TableCell>
                    <TableCell className="text-right">{(mission.months["4"] ? (mission.months["4"] / 1000).toFixed(1) : 0)}k€</TableCell>
                    <TableCell className="text-right">{(mission.months["5"] ? (mission.months["5"] / 1000).toFixed(1) : 0)}k€</TableCell>
                    <TableCell className="text-right">{(mission.months["6"] ? (mission.months["6"] / 1000).toFixed(1) : 0)}k€</TableCell>
                    <TableCell className="text-right">{(mission.months["7"] ? (mission.months["7"] / 1000).toFixed(1) : 0)}k€</TableCell>
                    <TableCell className="text-right">{(mission.months["8"] ? (mission.months["8"] / 1000).toFixed(1) : 0)}k€</TableCell>
                    <TableCell className="text-right">{(mission.months["9"] ? (mission.months["9"] / 1000).toFixed(1) : 0)}k€</TableCell>
                    <TableCell className="text-right">{(mission.months["10"] ? (mission.months["10"] / 1000).toFixed(1) : 0)}k€</TableCell>
                    <TableCell className="text-right">{(mission.months["11"] ? (mission.months["11"] / 1000).toFixed(1) : 0)}k€</TableCell>
                    <TableCell className="text-right font-medium">{(missionTotal / 1000).toFixed(1)}k€</TableCell>
                  </TableRow>
                );
              })}
              
              {/* Add a total row at the bottom */}
              {pipelineMissions && pipelineMissions.length > 0 && (
                <TableRow className="font-bold h-7">
                  <TableCell>TOTAL</TableCell>
                  <TableCell className="text-right">
                    {(pipelineMissions.reduce((sum, mission) => sum + (mission.months["0"] || 0), 0) / 1000).toFixed(1)}k€
                  </TableCell>
                  <TableCell className="text-right">
                    {(pipelineMissions.reduce((sum, mission) => sum + (mission.months["1"] || 0), 0) / 1000).toFixed(1)}k€
                  </TableCell>
                  <TableCell className="text-right">
                    {(pipelineMissions.reduce((sum, mission) => sum + (mission.months["2"] || 0), 0) / 1000).toFixed(1)}k€
                  </TableCell>
                  <TableCell className="text-right">
                    {(pipelineMissions.reduce((sum, mission) => sum + (mission.months["3"] || 0), 0) / 1000).toFixed(1)}k€
                  </TableCell>
                  <TableCell className="text-right">
                    {(pipelineMissions.reduce((sum, mission) => sum + (mission.months["4"] || 0), 0) / 1000).toFixed(1)}k€
                  </TableCell>
                  <TableCell className="text-right">
                    {(pipelineMissions.reduce((sum, mission) => sum + (mission.months["5"] || 0), 0) / 1000).toFixed(1)}k€
                  </TableCell>
                  <TableCell className="text-right">
                    {(pipelineMissions.reduce((sum, mission) => sum + (mission.months["6"] || 0), 0) / 1000).toFixed(1)}k€
                  </TableCell>
                  <TableCell className="text-right">
                    {(pipelineMissions.reduce((sum, mission) => sum + (mission.months["7"] || 0), 0) / 1000).toFixed(1)}k€
                  </TableCell>
                  <TableCell className="text-right">
                    {(pipelineMissions.reduce((sum, mission) => sum + (mission.months["8"] || 0), 0) / 1000).toFixed(1)}k€
                  </TableCell>
                  <TableCell className="text-right">
                    {(pipelineMissions.reduce((sum, mission) => sum + (mission.months["9"] || 0), 0) / 1000).toFixed(1)}k€
                  </TableCell>
                  <TableCell className="text-right">
                    {(pipelineMissions.reduce((sum, mission) => sum + (mission.months["10"] || 0), 0) / 1000).toFixed(1)}k€
                  </TableCell>
                  <TableCell className="text-right">
                    {(pipelineMissions.reduce((sum, mission) => sum + (mission.months["11"] || 0), 0) / 1000).toFixed(1)}k€
                  </TableCell>
                  <TableCell className="text-right font-bold">
                    {(pipelineMissions.reduce((sum, mission) => {
                      // Calculate total across all months for each mission and sum them up
                      const missionTotal = Object.values(mission.months).reduce((monthSum, value) => monthSum + (value || 0), 0);
                      return sum + missionTotal;
                    }, 0) / 1000).toFixed(1)}k€
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        );
      
      case 'renatclt':
        // Function to export consultant data to Excel
        const exportToExcel = () => {
          if (!consultantRevenueData || consultantRevenueData.length === 0) return;
          
          // Prepare data for export
          const headers = ["Consultant", "Mission", "Client", "Secteur", "Chiffre d'affaires"];
          
          // Create rows with consultant and mission data
          const rows = [];
          consultantRevenueData.forEach(consultant => {
            consultant.missions.forEach((mission, index) => {
              rows.push([
                index === 0 ? consultant.consultantName : "", // Only show consultant name in first row of their missions
                mission.missionName,
                mission.clientName,
                mission.sector,
                mission.revenue.toString()
              ]);
            });
            // Add empty row after each consultant for better readability
            rows.push(["", "", "", "", ""]);
          });
          
          // Add a total row
          rows.push([
            "TOTAL", 
            "", 
            "", 
            "",
            consultantRevenueData.reduce((sum, item) => sum + item.totalRevenue, 0).toString()
          ]);
          
          // Create CSV content
          let csvContent = headers.join(",") + "\n";
          rows.forEach(row => {
            // Properly escape fields that might contain commas or quotes
            const escapedRow = row.map(field => {
              // If field contains commas, quotes, or newlines, enclose in quotes
              if (field && (field.includes(",") || field.includes("\"") || field.includes("\n"))) {
                return `"${field.replace(/"/g, '""')}"`;
              }
              return field;
            });
            csvContent += escapedRow.join(",") + "\n";
          });
          
          // Create a blob and download the file
          const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.setAttribute("href", url);
          link.setAttribute("download", `CA_Consultants_${selectedYear}.csv`);
          link.style.visibility = "hidden";
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        };
        
        return (
          <div className="flex flex-col gap-6">
            {consultantRevenueData && consultantRevenueData.length > 0 ? (
              <div className="space-y-8">
                <div className="flex justify-between items-center">
                  <h2 className="text-lg font-medium">CA par Consultant {selectedYear}</h2>
                  <Button variant="outline" size="sm" onClick={exportToExcel} className="flex items-center gap-1">
                    <Download className="h-4 w-4" />
                    <span>Exporter</span>
                  </Button>
                </div>
                
                <div className="overflow-hidden shadow ring-1 ring-black ring-opacity-5 rounded-lg">
                  <table className="min-w-full divide-y divide-gray-300">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="py-3.5 pl-4 pr-3 text-left text-sm font-semibold text-gray-900 sm:pl-6">Consultant</th>
                        <th className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900">Missions principales</th>
                        <th className="px-3 py-3.5 text-right text-sm font-semibold text-gray-900">CA Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 bg-white">
                      {consultantRevenueData.map((item) => (
                        <tr 
                          key={item.consultantId} 
                          className="cursor-pointer hover:bg-gray-50 transition-colors"
                          onClick={() => setSelectedConsultant(item)}
                        >
                          <td className="whitespace-nowrap py-4 pl-4 pr-3 text-sm font-medium text-gray-900 sm:pl-6">
                            {item.consultantName}
                          </td>
                          <td className="px-3 py-4 text-sm text-gray-500">
                            <div className="space-y-1">
                              {item.missions.slice(0, 3).map((mission) => (
                                <div key={mission.missionId} className="flex justify-between">
                                  <span>{mission.missionName} ({mission.clientName})</span>
                                  <span className="font-medium">{formatCurrency(mission.revenue)}</span>
                                </div>
                              ))}
                              {item.missions.length > 3 && (
                                <div className="text-xs text-gray-400 italic">
                                  +{item.missions.length - 3} autres missions
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3 py-4 text-sm text-right font-medium">
                            {formatCurrency(item.totalRevenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-gray-50">
                      <tr>
                        <th className="py-3.5 pl-4 pr-3 text-left text-sm font-semibold text-gray-900 sm:pl-6">
                          Total
                        </th>
                        <th className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900"></th>
                        <th className="px-3 py-3.5 text-right text-sm font-semibold text-gray-900">
                          {formatCurrency(
                            consultantRevenueData.reduce((sum, item) => sum + item.totalRevenue, 0)
                          )}
                        </th>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            ) : consultantRevenueData === undefined ? (
              <p className="text-gray-500">Chargement des données de CA consultant...</p>
            ) : (
              <p className="text-gray-500">Aucune donnée de CA pour les consultants disponible pour l'année {selectedYear}.</p>
            )}
            
            {/* Consultant Details Dialog */}
            <Dialog open={selectedConsultant !== null} onOpenChange={(open) => !open && setSelectedConsultant(null)}>
              {selectedConsultant && (
                <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
                  <DialogHeader>
                    <DialogTitle className="text-xl">{selectedConsultant.consultantName}</DialogTitle>
                    <DialogDescription>
                      CA Total: <span className="font-bold">{formatCurrency(selectedConsultant.totalRevenue)}</span>
                    </DialogDescription>
                  </DialogHeader>
                  
                  <div className="mt-2 flex-1 overflow-y-auto pr-2">
                    <h3 className="text-lg font-medium mb-4">Détail des missions - {selectedYear}</h3>
                    
                    <div className="overflow-hidden shadow ring-1 ring-black ring-opacity-5 rounded-lg">
                      <table className="min-w-full divide-y divide-gray-300">
                        <thead className="bg-gray-50 sticky top-0 z-10">
                          <tr>
                            <th className="py-3 px-4 text-left text-sm font-semibold text-gray-900">Mission</th>
                            <th className="py-3 px-4 text-left text-sm font-semibold text-gray-900">Client</th>
                            <th className="py-3 px-4 text-left text-sm font-semibold text-gray-900">Secteur</th>
                            <th className="py-3 px-4 text-right text-sm font-semibold text-gray-900">Chiffre d'affaires</th>
                            <th className="py-3 px-4 text-right text-sm font-semibold text-gray-900">% du CA</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200 bg-white">
                          {selectedConsultant.missions.map((mission) => (
                            <tr key={mission.missionId}>
                              <td className="py-3 px-4 text-sm text-gray-900">{mission.missionName}</td>
                              <td className="py-3 px-4 text-sm text-gray-500">{mission.clientName}</td>
                              <td className="py-3 px-4 text-sm text-gray-500">{mission.sector}</td>
                              <td className="py-3 px-4 text-sm text-right font-medium">{formatCurrency(mission.revenue)}</td>
                              <td className="py-3 px-4 text-sm text-right">
                                {(mission.revenue / selectedConsultant.totalRevenue * 100).toFixed(1)}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    
                    <div className="mt-6 flex justify-end">
                      <div className="space-y-2">
                        <div className="text-sm text-gray-500">
                          Nombre de missions: <span className="font-medium">{selectedConsultant.missions.length}</span>
                        </div>
                        <div className="text-sm text-gray-500">
                          CA moyen par mission: <span className="font-medium">
                            {formatCurrency(selectedConsultant.totalRevenue / selectedConsultant.missions.length)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </DialogContent>
              )}
            </Dialog>
          </div>
        );
      
      case 'factuprojet':
        // Function to export mission budgets data to Excel
        const exportMissionDataToExcel = () => {
          if (!missionBudgets || missionBudgets.length === 0) return;
          
          // Prepare data for export
          const headers = [
            "Mission", 
            "Budget Consultant prev", 
            "Budget Consultant réel", 
            "Delta Budget",
            "Jours Consultant prev",
            "Jours Consultant réel",
            "Delta Jours"
          ];
          
          // Create rows with mission data
          const rows = missionBudgets.map(mission => [
            mission.name,
            mission.budgetConsultantPrev.toString(),
            mission.budgetConsultantReel.toString(),
            mission.deltaBudget.toString(),
            mission.joursConsultantPrev.toString(),
            mission.joursConsultantReel.toString(),
            mission.deltaJours.toString()
          ]);
          
          // Add a total row
          const totalRow = [
            "TOTAL", 
            missionBudgets.reduce((sum, m) => sum + m.budgetConsultantPrev, 0).toString(),
            missionBudgets.reduce((sum, m) => sum + m.budgetConsultantReel, 0).toString(),
            missionBudgets.reduce((sum, m) => sum + m.deltaBudget, 0).toString(),
            missionBudgets.reduce((sum, m) => sum + m.joursConsultantPrev, 0).toFixed(1),
            missionBudgets.reduce((sum, m) => sum + m.joursConsultantReel, 0).toFixed(1),
            missionBudgets.reduce((sum, m) => sum + m.deltaJours, 0).toFixed(1)
          ];
          
          rows.push(totalRow);
          
          // Create CSV content
          let csvContent = headers.join(",") + "\n";
          rows.forEach(row => {
            // Properly escape fields that might contain commas or quotes
            const escapedRow = row.map(field => {
              // If field contains commas, quotes, or newlines, enclose in quotes
              if (field && (field.includes(",") || field.includes("\"") || field.includes("\n"))) {
                return `"${field.replace(/"/g, '""')}"`;
              }
              return field;
            });
            csvContent += escapedRow.join(",") + "\n";
          });
          
          // Create a blob and download the file
          const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.setAttribute("href", url);
          link.setAttribute("download", `Facturation_Projets_${selectedYear}${selectedMonth ? '_M' + selectedMonth : ''}.csv`);
          link.style.visibility = "hidden";
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        };
        
        return (
          <div className="flex flex-col gap-6">
            {isLoadingMissionBudgets ? (
              <div className="flex justify-center py-8">
                <div className="flex flex-col items-center space-y-2">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent"></div>
                  <p className="text-sm text-gray-500">Chargement des données...</p>
                </div>
              </div>
            ) : (
              <>
                <div className="flex justify-between items-center">
                  <h2 className="text-lg font-medium">Facturation Projets {selectedYear}{selectedMonth ? `, Mois ${selectedMonth}` : ''}</h2>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={exportMissionDataToExcel} 
                    className="flex items-center gap-1"
                    disabled={!missionBudgets || missionBudgets.length === 0}
                  >
                    <Download className="h-4 w-4" />
                    <span>Exporter</span>
                  </Button>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Mission</TableHead>
                      <SortableTableHeader field="budgetConsultantPrev">
                        Budget Consultant prev
                      </SortableTableHeader>
                      <SortableTableHeader field="budgetConsultantReel">
                        Budget Consultant réel
                      </SortableTableHeader>
                      <SortableTableHeader field="deltaBudget">
                        Delta Budget
                      </SortableTableHeader>
                      <SortableTableHeader field="joursConsultantPrev">
                        Jours Consultant prev
                      </SortableTableHeader>
                      <SortableTableHeader field="joursConsultantReel">
                        Jours Consultant réel
                      </SortableTableHeader>
                      <SortableTableHeader field="deltaJours">
                        Delta Jours
                      </SortableTableHeader>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {getSortedMissionBudgets()?.map((mission) => (
                      <TableRow 
                        key={mission.id} 
                        className="cursor-pointer hover:bg-gray-50"
                        onClick={() => setSelectedMission(mission)}
                      >
                        <TableCell>{mission.name}</TableCell>
                        <TableCell className="text-right">{formatCurrency(mission.budgetConsultantPrev)}</TableCell>
                        <TableCell className="text-right">{formatCurrency(mission.budgetConsultantReel)}</TableCell>
                        <TableCell className={`text-right font-medium ${mission.deltaBudget > 0 ? 'text-green-600' : mission.deltaBudget < 0 ? 'text-red-600' : ''}`}>
                          {formatCurrency(mission.deltaBudget)}
                        </TableCell>
                        <TableCell className="text-right">{mission.joursConsultantPrev}</TableCell>
                        <TableCell className="text-right">{mission.joursConsultantReel}</TableCell>
                        <TableCell className={`text-right font-medium ${mission.deltaJours > 0 ? 'text-green-600' : mission.deltaJours < 0 ? 'text-red-600' : ''}`}>
                          {mission.deltaJours.toFixed(1)}
                        </TableCell>
                      </TableRow>
                    ))}
                    {!missionBudgets?.length && (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-4 text-muted-foreground">
                          Aucune donnée disponible
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                  {missionBudgets && missionBudgets.length > 0 && (
                    <tfoot className="bg-gray-50">
                      <tr>
                        <th className="py-3 px-4 text-left text-sm font-semibold text-gray-900">
                          Total
                        </th>
                        <th className="py-3 px-4 text-right text-sm font-semibold text-gray-900">
                          {formatCurrency(missionBudgets.reduce((sum, mission) => sum + mission.budgetConsultantPrev, 0))}
                        </th>
                        <th className="py-3 px-4 text-right text-sm font-semibold text-gray-900">
                          {formatCurrency(missionBudgets.reduce((sum, mission) => sum + mission.budgetConsultantReel, 0))}
                        </th>
                        <th className="py-3 px-4 text-right text-sm font-semibold text-gray-900">
                          {formatCurrency(missionBudgets.reduce((sum, mission) => sum + mission.deltaBudget, 0))}
                        </th>
                        <th className="py-3 px-4 text-right text-sm font-semibold text-gray-900">
                          {parseFloat(missionBudgets.reduce((sum, mission) => sum + mission.joursConsultantPrev, 0).toFixed(1))}
                        </th>
                        <th className="py-3 px-4 text-right text-sm font-semibold text-gray-900">
                          {parseFloat(missionBudgets.reduce((sum, mission) => sum + mission.joursConsultantReel, 0).toFixed(1))}
                        </th>
                        <th className="py-3 px-4 text-right text-sm font-semibold text-gray-900">
                          {parseFloat(missionBudgets.reduce((sum, mission) => sum + mission.deltaJours, 0).toFixed(1))}
                        </th>
                      </tr>
                    </tfoot>
                  )}
                </Table>
              </>
            )}

            {/* Mission Details Dialog */}
            <Dialog open={selectedMission !== null} onOpenChange={(open) => !open && setSelectedMission(null)}>
              {selectedMission && (
                <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
                  <DialogHeader>
                    <DialogTitle className="text-xl">{selectedMission.name}</DialogTitle>
                    <DialogDescription>
                      Budget Prévu: <span className="font-bold">{formatCurrency(selectedMission.budgetConsultantPrev)}</span> |
                      Budget Réel: <span className="font-bold">{formatCurrency(selectedMission.budgetConsultantReel)}</span>
                    </DialogDescription>
                  </DialogHeader>
                  
                  <div className="mt-2 flex-1 overflow-y-auto pr-2">
                    <h3 className="text-lg font-medium mb-4">Détail des consultants - {selectedYear}</h3>
                    
                    <div className="overflow-hidden shadow ring-1 ring-black ring-opacity-5 rounded-lg">
                      <table className="min-w-full divide-y divide-gray-300">
                        <thead className="bg-gray-50 sticky top-0 z-10">
                          <tr>
                            <th className="py-3 px-4 text-left text-sm font-semibold text-gray-900">Consultant</th>
                            <th className="py-3 px-4 text-left text-sm font-semibold text-gray-900">Équipe</th>
                            <th className="py-3 px-4 text-right text-sm font-semibold text-gray-900">TJM</th>
                            <th className="py-3 px-4 text-right text-sm font-semibold text-gray-900">Jours Prévus</th>
                            <th className="py-3 px-4 text-right text-sm font-semibold text-gray-900">Jours Réels</th>
                            <th className="py-3 px-4 text-right text-sm font-semibold text-gray-900">Budget Prévu</th>
                            <th className="py-3 px-4 text-right text-sm font-semibold text-gray-900">Budget Réel</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200 bg-white">
                          {isLoadingConsultants ? (
                            <tr>
                              <td colSpan={7} className="py-8 text-center">
                                <div className="flex justify-center">
                                  <div className="flex flex-col items-center space-y-2">
                                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent"></div>
                                    <p className="text-sm text-gray-500">Chargement des détails...</p>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          ) : missionConsultants.length > 0 ? (
                            missionConsultants.map((consultant) => (
                              <tr key={consultant.id}>
                                <td className="py-3 px-4 text-sm text-gray-900">{consultant.name}</td>
                                <td className="py-3 px-4 text-sm text-gray-500">{consultant.team}</td>
                                <td className="py-3 px-4 text-sm text-right">{formatCurrency(consultant.tjm)}</td>
                                <td className="py-3 px-4 text-sm text-right">{consultant.plannedDays.toFixed(1)}</td>
                                <td className="py-3 px-4 text-sm text-right">{consultant.actualDays.toFixed(1)}</td>
                                <td className="py-3 px-4 text-sm text-right font-medium">{formatCurrency(consultant.plannedBudget)}</td>
                                <td className="py-3 px-4 text-sm text-right font-medium">{formatCurrency(consultant.actualBudget)}</td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={7} className="py-4 text-center text-sm text-gray-500">
                                Aucun consultant trouvé pour cette mission
                              </td>
                            </tr>
                          )}
                        </tbody>
                        <tfoot className="bg-gray-50">
                          <tr>
                            <th className="py-3 px-4 text-left text-sm font-semibold text-gray-900" colSpan={3}>
                              Total
                            </th>
                            <th className="py-3 px-4 text-right text-sm font-semibold text-gray-900">
                              {parseFloat(missionConsultants.reduce((sum, c) => sum + c.plannedDays, 0).toFixed(1))}
                            </th>
                            <th className="py-3 px-4 text-right text-sm font-semibold text-gray-900">
                              {parseFloat(missionConsultants.reduce((sum, c) => sum + c.actualDays, 0).toFixed(1))}
                            </th>
                            <th className="py-3 px-4 text-right text-sm font-semibold text-gray-900">
                              {formatCurrency(missionConsultants.reduce((sum, c) => sum + c.plannedBudget, 0))}
                            </th>
                            <th className="py-3 px-4 text-right text-sm font-semibold text-gray-900">
                              {formatCurrency(missionConsultants.reduce((sum, c) => sum + c.actualBudget, 0))}
                            </th>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                    
                    <div className="mt-6 flex justify-end">
                      <div className="space-y-2">
                        <div className="text-sm text-gray-500">
                          Écart Budget: <span className={`font-medium ${selectedMission.deltaBudget >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {formatCurrency(selectedMission.deltaBudget)}
                          </span>
                        </div>
                        <div className="text-sm text-gray-500">
                          Écart Jours: <span className={`font-medium ${selectedMission.deltaJours >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {selectedMission.deltaJours.toFixed(1)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </DialogContent>
              )}
            </Dialog>
          </div>
        );
      
      default:
        return null;
    }
  };

  return (
    <Tabs defaultValue="rentabilite" className="w-full" onValueChange={setActiveTab}>
      <TabsList>
        <TabsTrigger value="rentabilite">Rentabilité</TabsTrigger>
        <TabsTrigger value="pipe">Pipe</TabsTrigger>
        <TabsTrigger value="renatclt">Renta CLT</TabsTrigger>
        <TabsTrigger value="factuprojet">Factu Projet</TabsTrigger>
      </TabsList>
      
      <TabsContent value="rentabilite">
        {renderTabContent()}
      </TabsContent>
      
      <TabsContent value="pipe">
        {renderTabContent()}
      </TabsContent>
      
      <TabsContent value="renatclt">
        {renderTabContent()}
      </TabsContent>
      
      <TabsContent value="factuprojet">
        {renderTabContent()}
      </TabsContent>
    </Tabs>
  );
} 
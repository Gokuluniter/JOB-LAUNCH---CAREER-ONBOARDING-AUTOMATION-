import { useState, useEffect, useCallback } from 'react';
import { Job } from '../types';
import jobApiService from '../services/jobApiService';
import enhancedJobApiService from '../services/enhancedJobApiService';
import { useJobContext } from '../contexts/JobContext';

interface UseJobsResult {
  jobs: Job[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  stats: { 
    total: number; 
    bySource: Record<string, number>; 
    cacheInfo: {
      lastRefresh: number;
      refreshCount: number;
      age: number;
      isStale: boolean;
    } | null;
  };
}

export const useJobs = (department: string, location: string = 'India'): UseJobsResult => {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { setJobsCache } = useJobContext();

  const fetchJobs = useCallback(async () => {
    if (!department) return;

    setLoading(true);
    setError(null);

    try {
      // Try enhanced job service first (uses JSearch API with proper capitalization)
      if (enhancedJobApiService.isConfigured()) {
        console.log('🌐 Fetching jobs from JSearch API...');
        const fetchedJobs = await enhancedJobApiService.fetchJobs(department, location);
        setJobs(fetchedJobs);
        setJobsCache(`${department}_${location}`, fetchedJobs);
        console.log(`✅ Fetched ${fetchedJobs.length} jobs from JSearch`);
      } else {
        console.log('⚠️ JSearch not configured, using existing service');
        const fetchedJobs = await jobApiService.fetchJobsFromAllPlatforms(department, location);
        setJobs(fetchedJobs);
        setJobsCache(`${department}_${location}`, fetchedJobs);
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch jobs';
      setError(errorMessage);
      console.error('Error fetching jobs:', err);
    } finally {
      setLoading(false);
    }
  }, [department, location, setJobsCache]);

  const refetch = useCallback(async () => {
    // Clear cache before refetching
    jobApiService.clearCache(department);
    await fetchJobs();
  }, [department, fetchJobs]);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const stats = jobApiService.getJobStats(department);

  return {
    jobs,
    loading,
    error,
    refetch,
    stats
  };
};

export default useJobs;

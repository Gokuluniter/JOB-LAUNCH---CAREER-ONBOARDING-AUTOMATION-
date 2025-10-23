import { Job } from '../types';

/**
 * Enhanced Job API Service using JSearch API (RapidAPI)
 * 
 * JSearch provides access to:
 * - LinkedIn Jobs
 * - Indeed Jobs
 * - Glassdoor Jobs
 * - ZipRecruiter
 * - And many more platforms
 * 
 * All through a single API endpoint!
 */

interface JSearchJob {
  job_id: string;
  employer_name: string;
  employer_logo?: string;
  employer_website?: string;
  job_employment_type: string;
  job_title: string;
  job_apply_link: string;
  job_description: string;
  job_is_remote: boolean;
  job_posted_at_timestamp: number;
  job_posted_at_datetime_utc: string;
  job_city?: string;
  job_state?: string;
  job_country: string;
  job_latitude?: number;
  job_longitude?: number;
  job_benefits?: string[];
  job_google_link?: string;
  job_offer_expiration_datetime_utc?: string;
  job_offer_expiration_timestamp?: number;
  job_required_experience?: {
    no_experience_required: boolean;
    required_experience_in_months: number;
    experience_mentioned: boolean;
    experience_preferred: boolean;
  };
  job_required_skills?: string[];
  job_required_education?: {
    postgraduate_degree: boolean;
    professional_degree: boolean;
    high_school: boolean;
    associates_degree: boolean;
    bachelors_degree: boolean;
    degree_mentioned: boolean;
    degree_preferred: boolean;
    professional_degree_mentioned: boolean;
  };
  job_experience_in_place_of_education: boolean;
  job_min_salary?: number;
  job_max_salary?: number;
  job_salary_currency?: string;
  job_salary_period?: string;
  job_highlights?: {
    Qualifications?: string[];
    Responsibilities?: string[];
    Benefits?: string[];
  };
  job_job_title?: string;
  job_posting_language: string;
  job_onet_soc?: string;
  job_onet_job_zone?: string;
}

class EnhancedJobApiService {
  private readonly RAPIDAPI_KEY: string;
  private readonly RAPIDAPI_HOST = 'jsearch.p.rapidapi.com';
  private readonly BASE_URL = 'https://jsearch.p.rapidapi.com';
  private cache: Map<string, { data: Job[]; timestamp: number }> = new Map();
  private readonly CACHE_DURATION = 15 * 60 * 1000; // 15 minutes

  // Department to job query mapping for better results
  private readonly DEPARTMENT_QUERIES: Record<string, string[]> = {
    'Computer Science': ['software engineer', 'full stack developer', 'backend developer', 'frontend developer'],
    'Information Technology': ['IT support', 'system administrator', 'network engineer', 'DevOps engineer'],
    'Electronics and Communication Engineering': ['embedded systems engineer', 'hardware engineer', 'telecommunications engineer'],
    'Mechanical Engineering': ['mechanical engineer', 'design engineer', 'manufacturing engineer', 'CAD engineer'],
    'Civil Engineering': ['civil engineer', 'structural engineer', 'construction engineer', 'site engineer'],
    'Electrical Engineering': ['electrical engineer', 'power systems engineer', 'control systems engineer'],
    'Business Administration': ['business analyst', 'operations manager', 'project manager', 'consultant'],
    'Marketing': ['marketing specialist', 'digital marketing', 'brand manager', 'content marketing'],
    'Data Science': ['data scientist', 'data analyst', 'machine learning engineer', 'business intelligence analyst'],
    'Artificial Intelligence': ['AI engineer', 'machine learning engineer', 'deep learning engineer', 'NLP engineer'],
    'Cybersecurity': ['cybersecurity analyst', 'security engineer', 'penetration tester', 'SOC analyst']
  };

  constructor() {
    this.RAPIDAPI_KEY = import.meta.env.VITE_RAPIDAPI_KEY || '';
  }

  /**
   * Fetch jobs from JSearch API
   */
  async fetchJobs(department: string, location: string = 'India'): Promise<Job[]> {
    const cacheKey = `${department}_${location}`;
    
    // Check cache first
    const cached = this.cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < this.CACHE_DURATION) {
      console.log('✅ Returning cached jobs for', department);
      return cached.data;
    }

    // Always include simulation job at the top
    const simulationJobs = this.getSimulationJobs(department);

    if (!this.RAPIDAPI_KEY) {
      console.warn('⚠️ RapidAPI key not configured, using mock data');
      const mockJobs = this.getMockJobs(department, location);
      return [...simulationJobs, ...mockJobs];
    }

    try {
      const queries = this.DEPARTMENT_QUERIES[department] || [department.toLowerCase()];
      const allJobs: Job[] = [];

      // Fetch jobs for each query (limit to 2 queries to avoid rate limits)
      for (const query of queries.slice(0, 2)) {
        const jobs = await this.fetchJobsByQuery(query, location);
        allJobs.push(...jobs);
      }

      // Remove duplicates
      const uniqueJobs = this.removeDuplicates(allJobs);

      // Add simulation job at the beginning
      const finalJobs = [...simulationJobs, ...uniqueJobs];

      // Cache the results
      this.cache.set(cacheKey, {
        data: finalJobs,
        timestamp: Date.now()
      });

      console.log(`✅ Fetched ${finalJobs.length} jobs (including ${simulationJobs.length} simulation) for ${department} in ${location}`);
      return finalJobs;

    } catch (error) {
      console.error('❌ Error fetching jobs from JSearch:', error);
      const mockJobs = this.getMockJobs(department, location);
      return [...simulationJobs, ...mockJobs];
    }
  }

  /**
   * Fetch jobs by specific query
   */
  private async fetchJobsByQuery(query: string, location: string): Promise<Job[]> {
    try {
      const params = new URLSearchParams({
        query: `${query} in ${location}`,
        page: '1',
        num_pages: '1',
        date_posted: 'month', // Jobs from last month
        remote_jobs_only: 'false',
        employment_types: 'FULLTIME,PARTTIME,INTERN'
      });

      const response = await fetch(`${this.BASE_URL}/search?${params}`, {
        method: 'GET',
        headers: {
          'X-RapidAPI-Key': this.RAPIDAPI_KEY,
          'X-RapidAPI-Host': this.RAPIDAPI_HOST
        }
      });

      if (!response.ok) {
        throw new Error(`JSearch API error: ${response.status}`);
      }

      const data = await response.json();
      
      if (!data.data || data.data.length === 0) {
        console.log(`No jobs found for query: ${query}`);
        return [];
      }

      return data.data.map((job: JSearchJob) => this.transformJSearchJob(job));

    } catch (error) {
      console.error(`Error fetching jobs for query "${query}":`, error);
      return [];
    }
  }

  /**
   * Transform JSearch job format to our Job interface
   */
  private transformJSearchJob(jsearchJob: JSearchJob): Job {
    // Determine job type
    let jobType: 'full-time' | 'part-time' | 'internship' = 'full-time';
    if (jsearchJob.job_employment_type?.toLowerCase().includes('intern')) {
      jobType = 'internship';
    } else if (jsearchJob.job_employment_type?.toLowerCase().includes('part')) {
      jobType = 'part-time';
    }

    // Extract location
    const location = [
      jsearchJob.job_city,
      jsearchJob.job_state,
      jsearchJob.job_country
    ].filter(Boolean).join(', ') || 'Remote';

    // Extract salary
    let salary = 'Not specified';
    if (jsearchJob.job_min_salary && jsearchJob.job_max_salary) {
      const currency = jsearchJob.job_salary_currency || '₹';
      const period = jsearchJob.job_salary_period || 'year';
      salary = `${currency}${this.formatSalary(jsearchJob.job_min_salary)}-${this.formatSalary(jsearchJob.job_max_salary)}/${period}`;
    }

    // Extract requirements
    const requirements = [
      ...(jsearchJob.job_required_skills || []),
      ...(jsearchJob.job_highlights?.Qualifications || [])
    ].slice(0, 6);

    // Determine experience level
    let experience = 'Entry Level';
    if (jsearchJob.job_required_experience) {
      const months = jsearchJob.job_required_experience.required_experience_in_months;
      if (months === 0 || jsearchJob.job_required_experience.no_experience_required) {
        experience = 'Entry Level';
      } else if (months <= 36) {
        experience = `${Math.floor(months / 12)}-${Math.ceil(months / 12)} years`;
      } else {
        experience = `${Math.floor(months / 12)}+ years`;
      }
    }

    // Calculate how long ago the job was posted
    const postedDate = this.formatPostedDate(jsearchJob.job_posted_at_datetime_utc);

    return {
      id: `jsearch_${jsearchJob.job_id}`,
      title: this.capitalizeTitle(jsearchJob.job_title),
      company: jsearchJob.employer_name,
      department: this.determineDepartment(jsearchJob.job_title, jsearchJob.job_description),
      location,
      type: jobType,
      experience,
      description: jsearchJob.job_description.substring(0, 500) + '...',
      requirements: requirements.length > 0 ? requirements : ['See job description for details'],
      salary,
      posted: postedDate,
      source: 'indeed', // JSearch aggregates from multiple sources
      isSimulation: false
    };
  }

  /**
   * Capitalize job title properly (first letter of each word)
   */
  private capitalizeTitle(title: string): string {
    if (!title) return '';
    
    return title
      .toLowerCase()
      .split(' ')
      .map(word => {
        // Handle special cases
        if (word === 'ai' || word === 'ml' || word === 'ui' || word === 'ux') {
          return word.toUpperCase();
        }
        if (word === 'it' || word === 'hr' || word === 'seo' || word === 'sem') {
          return word.toUpperCase();
        }
        // Capitalize first letter
        return word.charAt(0).toUpperCase() + word.slice(1);
      })
      .join(' ');
  }

  /**
   * Determine department based on job title and description
   */
  private determineDepartment(title: string, description: string): string {
    const text = `${title} ${description}`.toLowerCase();
    
    for (const [department, keywords] of Object.entries(this.DEPARTMENT_QUERIES)) {
      if (keywords.some(keyword => text.includes(keyword.toLowerCase()))) {
        return department;
      }
    }
    
    return 'Computer Science'; // Default
  }

  /**
   * Format salary for display
   */
  private formatSalary(amount: number): string {
    if (amount >= 100000) {
      return `${(amount / 100000).toFixed(1)}L`;
    } else if (amount >= 1000) {
      return `${(amount / 1000).toFixed(0)}K`;
    }
    return amount.toString();
  }

  /**
   * Format posted date
   */
  private formatPostedDate(dateString: string): string {
    try {
      const date = new Date(dateString);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
      
      if (diffDays === 0) return 'Today';
      if (diffDays === 1) return '1 day ago';
      if (diffDays < 7) return `${diffDays} days ago`;
      if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
      return `${Math.floor(diffDays / 30)} months ago`;
    } catch {
      return 'Recently';
    }
  }

  /**
   * Remove duplicate jobs
   */
  private removeDuplicates(jobs: Job[]): Job[] {
    const seen = new Set<string>();
    return jobs.filter(job => {
      const key = `${job.title.toLowerCase()}_${job.company.toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  /**
   * Get simulation jobs for practice (golden jobs with full hiring process)
   */
  private getSimulationJobs(department: string): Job[] {
    const simulationJobMap: Record<string, { title: string; company: string; requirements: string[]; salary: string }> = {
      'Computer Science': {
        title: 'Full Stack Developer',
        company: 'TechCorp Solutions',
        requirements: ['React.js', 'Node.js', 'JavaScript', 'HTML/CSS', 'Database knowledge'],
        salary: '₹6-8 LPA'
      },
      'Information Technology': {
        title: 'System Administrator',
        company: 'CloudTech Systems',
        requirements: ['Linux Administration', 'Network Management', 'Cloud Platforms', 'Security Basics'],
        salary: '₹5-7 LPA'
      },
      'Electronics and Communication Engineering': {
        title: 'Embedded Systems Engineer',
        company: 'ElectroTech Innovations',
        requirements: ['Microcontrollers', 'C/C++ Programming', 'Circuit Design', 'PCB Layout'],
        salary: '₹4-6 LPA'
      },
      'Mechanical Engineering': {
        title: 'Design Engineer',
        company: 'MechPro Industries',
        requirements: ['AutoCAD', 'SolidWorks', 'Mechanical Design', 'Manufacturing Processes'],
        salary: '₹4-6 LPA'
      },
      'Civil Engineering': {
        title: 'Structural Engineer',
        company: 'BuildCorp Infrastructure',
        requirements: ['Structural Analysis', 'AutoCAD', 'STAAD Pro', 'Building Codes'],
        salary: '₹3.5-5.5 LPA'
      },
      'Electrical Engineering': {
        title: 'Power Systems Engineer',
        company: 'PowerGrid Solutions',
        requirements: ['Power Systems', 'Electrical Design', 'MATLAB', 'Power Distribution'],
        salary: '₹4-6 LPA'
      },
      'Business Administration': {
        title: 'Business Analyst',
        company: 'StrategyCorp Consulting',
        requirements: ['Business Analysis', 'Data Analysis', 'Excel', 'Process Mapping'],
        salary: '₹4-6 LPA'
      },
      'Marketing': {
        title: 'Digital Marketing Specialist',
        company: 'BrandBoost Agency',
        requirements: ['Digital Marketing', 'Social Media', 'Google Analytics', 'Content Creation'],
        salary: '₹3.5-5 LPA'
      },
      'Data Science': {
        title: 'Data Scientist',
        company: 'DataInsight Analytics',
        requirements: ['Python', 'Machine Learning', 'Statistics', 'SQL'],
        salary: '₹6-9 LPA'
      },
      'Artificial Intelligence': {
        title: 'AI Engineer',
        company: 'AI Innovations Lab',
        requirements: ['Machine Learning', 'Deep Learning', 'Python', 'TensorFlow/PyTorch'],
        salary: '₹7-10 LPA'
      },
      'Cybersecurity': {
        title: 'Cybersecurity Analyst',
        company: 'SecureTech Solutions',
        requirements: ['Network Security', 'Ethical Hacking', 'Security Tools', 'Risk Assessment'],
        salary: '₹5-8 LPA'
      }
    };

    const simulationJob = simulationJobMap[department];
    if (!simulationJob) {
      return [];
    }

    return [{
      id: `simulation_${department.toLowerCase().replace(/\s+/g, '_')}`,
      title: simulationJob.title,
      company: simulationJob.company,
      department: department,
      location: 'Multiple Locations',
      type: 'full-time',
      experience: 'Entry Level',
      description: `🎯 Experience our complete hiring simulation for ${simulationJob.title}! This simulation covers the entire recruitment process from application to job offer. Upload your resume, get AI-powered analysis, complete a live interview, and receive a job offer email. Perfect for ${department} students to practice interview skills and understand the hiring process.`,
      requirements: simulationJob.requirements,
      salary: simulationJob.salary,
      posted: '1 day ago',
      source: 'linkedin',
      isSimulation: true
    }];
  }

  /**
   * Get mock jobs as fallback
   */
  private getMockJobs(department: string, location: string): Job[] {
    return [
      {
        id: `mock_${Date.now()}_1`,
        title: this.capitalizeTitle(`${department} Developer`),
        company: 'Tech Solutions India',
        department: department,
        location: location,
        type: 'full-time',
        experience: '0-2 years',
        description: `Join our team as a ${department} developer. Great opportunity for fresh graduates in ${location}.`,
        requirements: ['Programming', 'Problem Solving', 'Team Work'],
        salary: '₹3-6 LPA',
        posted: '1 day ago',
        source: 'internal'
      },
      {
        id: `mock_${Date.now()}_2`,
        title: this.capitalizeTitle(`${department} Intern`),
        company: 'Innovation Labs',
        department: department,
        location: location,
        type: 'internship',
        experience: 'Entry Level',
        description: `Exciting internship opportunity in ${department}. Learn and grow with us.`,
        requirements: ['Basic knowledge', 'Enthusiasm', 'Quick learner'],
        salary: '₹15,000-25,000/month',
        posted: '2 days ago',
        source: 'internal'
      }
    ];
  }

  /**
   * Clear cache
   */
  clearCache(department?: string): void {
    if (department) {
      const keys = Array.from(this.cache.keys()).filter(key => key.startsWith(department));
      keys.forEach(key => this.cache.delete(key));
    } else {
      this.cache.clear();
    }
  }

  /**
   * Check if API is configured
   */
  isConfigured(): boolean {
    return this.RAPIDAPI_KEY.length > 0;
  }
}

export const enhancedJobApiService = new EnhancedJobApiService();
export default enhancedJobApiService;


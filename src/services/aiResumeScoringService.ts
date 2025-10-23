import { GoogleGenerativeAI } from '@google/generative-ai';

interface AIResumeScore {
  overall: number;
  breakdown: {
    technicalSkills: number;
    education: number;
    experience: number;
    projects: number;
    achievements: number;
    formatting: number;
    atsCompatibility: number;
    jobAlignment: number;
  };
  feedback: string[];
  suggestions: string[];
  aiInsights: string;
  confidence: number;
}

class AIResumeScoringService {
  private genAI: GoogleGenerativeAI | null = null;
  private model: ReturnType<GoogleGenerativeAI['getGenerativeModel']> | null = null;

  constructor() {
    const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
    if (apiKey) {
      this.genAI = new GoogleGenerativeAI(apiKey);
      this.model = this.genAI.getGenerativeModel({ 
        model: import.meta.env.VITE_GEMINI_MODEL || 'gemini-2.0-flash-exp'
      });
    }
  }

  async scoreResumeWithAI(
    resumeContent: string, 
    jobRequirements: string[],
    jobTitle: string,
    companyName: string
  ): Promise<AIResumeScore> {
    if (!this.model) {
      console.warn('Gemini AI not configured, falling back to traditional scoring');
      return this.getFallbackScore();
    }

    try {
      const prompt = this.buildResumeAnalysisPrompt(
        resumeContent, 
        jobRequirements, 
        jobTitle, 
        companyName
      );

      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      const text = response.text();

      console.log('🤖 Gemini AI Resume Analysis:', text);

      return this.parseAIResponse(text);
    } catch (error) {
      console.error('❌ AI Resume Scoring Error:', error);
      return this.getFallbackScore();
    }
  }

  private buildResumeAnalysisPrompt(
    resumeContent: string,
    jobRequirements: string[],
    jobTitle: string,
    companyName: string
  ): string {
    return `You are an expert HR professional and technical recruiter analyzing a resume for a ${jobTitle} position at ${companyName}.

**Job Requirements:**
${jobRequirements.map((req, i) => `${i + 1}. ${req}`).join('\n')}

**Resume Content:**
${resumeContent}

**Your Task:**
Analyze this resume comprehensively and provide a detailed evaluation in the following JSON format:

{
  "overall": <number 0-100>,
  "breakdown": {
    "technicalSkills": <number 0-100>,
    "education": <number 0-100>,
    "experience": <number 0-100>,
    "projects": <number 0-100>,
    "achievements": <number 0-100>,
    "formatting": <number 0-100>,
    "atsCompatibility": <number 0-100>,
    "jobAlignment": <number 0-100>
  },
  "feedback": [
    "Positive feedback point 1",
    "Positive feedback point 2",
    "Positive feedback point 3"
  ],
  "suggestions": [
    "Improvement suggestion 1",
    "Improvement suggestion 2",
    "Improvement suggestion 3"
  ],
  "aiInsights": "A comprehensive paragraph explaining the candidate's strengths, weaknesses, and overall fit for the role. Include specific examples from their resume.",
  "confidence": <number 0-100>
}

**Evaluation Criteria:**

1. **Technical Skills (0-100):**
   - Relevance to job requirements
   - Depth and breadth of technical knowledge
   - Modern vs. outdated technologies
   - Skill proficiency levels

2. **Education (0-100):**
   - Degree relevance to the position
   - Academic achievements (GPA, honors, publications)
   - Certifications and continuous learning
   - Educational institution reputation

3. **Experience (0-100):**
   - Relevant work experience quality
   - Career progression and growth
   - Impact and achievements in previous roles
   - Internships and practical experience

4. **Projects (0-100):**
   - Project complexity and relevance
   - Technologies used in projects
   - Project outcomes and impact
   - GitHub/portfolio links quality

5. **Achievements (0-100):**
   - Awards, recognitions, competitions
   - Certifications and professional development
   - Leadership roles and initiatives
   - Publications and contributions

6. **Formatting (0-100):**
   - Resume structure and organization
   - Readability and visual appeal
   - Professional presentation
   - Length appropriateness (1-2 pages)

7. **ATS Compatibility (0-100):**
   - Keyword optimization for applicant tracking systems
   - Standard section headers
   - Avoiding graphics/tables that confuse ATS
   - File format compatibility

8. **Job Alignment (0-100):**
   - How well the resume matches the job requirements
   - Relevant experience for this specific role
   - Cultural fit indicators
   - Potential for success in the position

**Important:**
- Be honest and constructive in your evaluation
- Provide specific, actionable feedback
- Consider both technical and soft skill indicators
- Evaluate the candidate's potential, not just current skills
- Return ONLY valid JSON, no additional text

Analyze the resume now:`;
  }

  private parseAIResponse(responseText: string): AIResumeScore {
    try {
      // Try to extract JSON from the response
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in AI response');
      }

      const parsed = JSON.parse(jsonMatch[0]);

      // Validate and return the parsed response
      return {
        overall: Math.min(100, Math.max(0, parsed.overall || 70)),
        breakdown: {
          technicalSkills: Math.min(100, Math.max(0, parsed.breakdown?.technicalSkills || 70)),
          education: Math.min(100, Math.max(0, parsed.breakdown?.education || 70)),
          experience: Math.min(100, Math.max(0, parsed.breakdown?.experience || 70)),
          projects: Math.min(100, Math.max(0, parsed.breakdown?.projects || 70)),
          achievements: Math.min(100, Math.max(0, parsed.breakdown?.achievements || 70)),
          formatting: Math.min(100, Math.max(0, parsed.breakdown?.formatting || 70)),
          atsCompatibility: Math.min(100, Math.max(0, parsed.breakdown?.atsCompatibility || 70)),
          jobAlignment: Math.min(100, Math.max(0, parsed.breakdown?.jobAlignment || 70))
        },
        feedback: parsed.feedback || ['Resume analyzed successfully'],
        suggestions: parsed.suggestions || ['Continue developing your skills'],
        aiInsights: parsed.aiInsights || 'The candidate shows promise for this position.',
        confidence: Math.min(100, Math.max(0, parsed.confidence || 85))
      };
    } catch (error) {
      console.error('❌ Error parsing AI response:', error);
      console.log('Raw AI Response:', responseText);
      return this.getFallbackScore();
    }
  }

  private getFallbackScore(): AIResumeScore {
    return {
      overall: 75,
      breakdown: {
        technicalSkills: 75,
        education: 75,
        experience: 75,
        projects: 75,
        achievements: 75,
        formatting: 75,
        atsCompatibility: 75,
        jobAlignment: 75
      },
      feedback: [
        'AI analysis temporarily unavailable',
        'Using standard scoring method',
        'Please try again later for AI-powered insights'
      ],
      suggestions: [
        'Highlight relevant technical skills',
        'Quantify your achievements with metrics',
        'Tailor your resume to the job description'
      ],
      aiInsights: 'AI analysis is temporarily unavailable. The resume appears to meet basic requirements for the position.',
      confidence: 60
    };
  }

  // Quick validation method (doesn't use AI, for fast checks)
  quickValidation(resumeContent: string): {
    isValid: boolean;
    issues: string[];
    score: number;
  } {
    const issues: string[] = [];
    let score = 100;

    // Check minimum length
    if (resumeContent.length < 200) {
      issues.push('Resume is too short (minimum 200 characters)');
      score -= 30;
    }

    // Check for contact information
    if (!resumeContent.includes('@') || !resumeContent.match(/\d{10}/)) {
      issues.push('Missing contact information (email or phone)');
      score -= 20;
    }

    // Check for key sections
    const sections = ['education', 'experience', 'skills', 'project'];
    const missingSections = sections.filter(s => 
      !resumeContent.toLowerCase().includes(s)
    );
    if (missingSections.length > 0) {
      issues.push(`Missing sections: ${missingSections.join(', ')}`);
      score -= missingSections.length * 10;
    }

    return {
      isValid: issues.length === 0,
      issues,
      score: Math.max(0, score)
    };
  }

  // Check if AI service is available
  isAIAvailable(): boolean {
    return this.model !== null;
  }

  // Get AI model info
  getModelInfo(): { available: boolean; model: string } {
    return {
      available: this.model !== null,
      model: import.meta.env.VITE_GEMINI_MODEL || 'gemini-2.0-flash-exp'
    };
  }
}

export const aiResumeScoringService = new AIResumeScoringService();
export default aiResumeScoringService;


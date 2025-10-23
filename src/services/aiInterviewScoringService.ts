import { GoogleGenerativeAI } from '@google/generative-ai';

interface InterviewQuestion {
  id: string;
  question: string;
  type: 'technical' | 'behavioral' | 'situational';
  expectedPoints: string[];
}

interface AIInterviewScore {
  overall: number;
  questionScores: Array<{
    questionIndex: number;
    score: number;
    feedback: string;
    strengths: string[];
    improvements: string[];
  }>;
  breakdown: {
    communication: number;
    technicalKnowledge: number;
    problemSolving: number;
    culturalFit: number;
    clarity: number;
    depth: number;
  };
  feedback: string[];
  suggestions: string[];
  aiInsights: string;
  confidence: number;
}

class AIInterviewScoringService {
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

  async scoreInterviewWithAI(
    questions: InterviewQuestion[],
    answers: string[],
    jobTitle: string,
    companyName: string,
    department: string
  ): Promise<AIInterviewScore> {
    if (!this.model) {
      console.warn('Gemini AI not configured, falling back to traditional scoring');
      return this.getFallbackScore(questions.length);
    }

    try {
      const prompt = this.buildInterviewAnalysisPrompt(
        questions,
        answers,
        jobTitle,
        companyName,
        department
      );

      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      const text = response.text();

      console.log('🤖 Gemini AI Interview Analysis:', text);

      return this.parseAIResponse(text, questions.length);
    } catch (error) {
      console.error('❌ AI Interview Scoring Error:', error);
      return this.getFallbackScore(questions.length);
    }
  }

  private buildInterviewAnalysisPrompt(
    questions: InterviewQuestion[],
    answers: string[],
    jobTitle: string,
    companyName: string,
    department: string
  ): string {
    const qaContent = questions.map((q, i) => `
**Question ${i + 1} (${q.type}):**
${q.question}

**Expected Points:**
${q.expectedPoints.map((pt, idx) => `${idx + 1}. ${pt}`).join('\n')}

**Candidate's Answer:**
${answers[i] || 'No answer provided'}

---
`).join('\n');

    return `You are an expert technical interviewer and HR professional evaluating a candidate's interview performance for a ${jobTitle} position in the ${department} department at ${companyName}.

${qaContent}

**Your Task:**
Analyze this interview comprehensively and provide a detailed evaluation in the following JSON format:

{
  "overall": <number 0-100>,
  "questionScores": [
    {
      "questionIndex": 0,
      "score": <number 0-100>,
      "feedback": "Specific feedback for this question",
      "strengths": ["Strength 1", "Strength 2"],
      "improvements": ["Improvement 1", "Improvement 2"]
    }
    // ... for each question
  ],
  "breakdown": {
    "communication": <number 0-100>,
    "technicalKnowledge": <number 0-100>,
    "problemSolving": <number 0-100>,
    "culturalFit": <number 0-100>,
    "clarity": <number 0-100>,
    "depth": <number 0-100>
  },
  "feedback": [
    "Overall positive feedback 1",
    "Overall positive feedback 2",
    "Overall positive feedback 3"
  ],
  "suggestions": [
    "Improvement suggestion 1",
    "Improvement suggestion 2",
    "Improvement suggestion 3"
  ],
  "aiInsights": "A comprehensive paragraph analyzing the candidate's overall performance, communication style, technical competence, and fit for the role. Include specific examples from their answers.",
  "confidence": <number 0-100>
}

**Evaluation Criteria:**

1. **Communication (0-100):**
   - Clarity of expression
   - Articulation and language proficiency
   - Structure and organization of answers
   - Professional communication style

2. **Technical Knowledge (0-100):**
   - Depth of technical understanding
   - Accuracy of technical information
   - Relevance to the role requirements
   - Practical application of knowledge

3. **Problem Solving (0-100):**
   - Analytical thinking approach
   - Creative problem-solving skills
   - Systematic thinking process
   - Ability to break down complex problems

4. **Cultural Fit (0-100):**
   - Alignment with company values
   - Team collaboration indicators
   - Adaptability and flexibility
   - Passion and enthusiasm for the role

5. **Clarity (0-100):**
   - Clear and concise answers
   - Avoiding ambiguity
   - Direct addressing of questions
   - Use of examples and evidence

6. **Depth (0-100):**
   - Detailed vs. superficial answers
   - Demonstration of deep understanding
   - Going beyond surface-level responses
   - Providing context and reasoning

**Scoring Guidelines:**
- 90-100: Exceptional performance, hire immediately
- 80-89: Strong candidate, definitely proceed
- 70-79: Good candidate, meets requirements
- 60-69: Acceptable but needs development
- 50-59: Below average, significant concerns
- Below 50: Not suitable for the position

**For Each Question:**
- Evaluate against the expected points
- Consider answer quality, not just length
- Look for specific examples and evidence
- Assess technical accuracy and relevance
- Consider communication effectiveness

**Important:**
- Be constructive and encouraging in feedback
- Provide specific, actionable suggestions
- Consider the candidate's potential for growth
- Evaluate holistically, not just keyword matching
- Return ONLY valid JSON, no additional text

Analyze the interview now:`;
  }

  private parseAIResponse(responseText: string, numQuestions: number): AIInterviewScore {
    try {
      // Try to extract JSON from the response
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in AI response');
      }

      const parsed = JSON.parse(jsonMatch[0]);

      // Ensure we have scores for all questions
      const questionScores = Array.from({ length: numQuestions }, (_, i) => {
        const existing = parsed.questionScores?.find((qs: { questionIndex: number }) => qs.questionIndex === i);
        return existing || {
          questionIndex: i,
          score: 75,
          feedback: 'Answer evaluated',
          strengths: ['Provided a response'],
          improvements: ['Could provide more detail']
        };
      });

      return {
        overall: Math.min(100, Math.max(0, parsed.overall || 75)),
        questionScores,
        breakdown: {
          communication: Math.min(100, Math.max(0, parsed.breakdown?.communication || 75)),
          technicalKnowledge: Math.min(100, Math.max(0, parsed.breakdown?.technicalKnowledge || 75)),
          problemSolving: Math.min(100, Math.max(0, parsed.breakdown?.problemSolving || 75)),
          culturalFit: Math.min(100, Math.max(0, parsed.breakdown?.culturalFit || 75)),
          clarity: Math.min(100, Math.max(0, parsed.breakdown?.clarity || 75)),
          depth: Math.min(100, Math.max(0, parsed.breakdown?.depth || 75))
        },
        feedback: parsed.feedback || ['Interview completed successfully'],
        suggestions: parsed.suggestions || ['Continue developing your interview skills'],
        aiInsights: parsed.aiInsights || 'The candidate demonstrated competence during the interview.',
        confidence: Math.min(100, Math.max(0, parsed.confidence || 85))
      };
    } catch (error) {
      console.error('❌ Error parsing AI response:', error);
      console.log('Raw AI Response:', responseText);
      return this.getFallbackScore(numQuestions);
    }
  }

  private getFallbackScore(numQuestions: number): AIInterviewScore {
    return {
      overall: 75,
      questionScores: Array.from({ length: numQuestions }, (_, i) => ({
        questionIndex: i,
        score: 75,
        feedback: 'AI analysis temporarily unavailable',
        strengths: ['Provided a response to the question'],
        improvements: ['Could be more detailed']
      })),
      breakdown: {
        communication: 75,
        technicalKnowledge: 75,
        problemSolving: 75,
        culturalFit: 75,
        clarity: 75,
        depth: 75
      },
      feedback: [
        'AI analysis temporarily unavailable',
        'Using standard scoring method',
        'Please try again later for AI-powered insights'
      ],
      suggestions: [
        'Practice articulating your thoughts clearly',
        'Provide specific examples from your experience',
        'Structure your answers using the STAR method'
      ],
      aiInsights: 'AI analysis is temporarily unavailable. The candidate provided responses to all questions.',
      confidence: 60
    };
  }

  // Score a single answer (useful for real-time feedback)
  async scoreSingleAnswer(
    question: InterviewQuestion,
    answer: string,
    jobTitle: string
  ): Promise<{
    score: number;
    feedback: string;
    strengths: string[];
    improvements: string[];
  }> {
    if (!this.model) {
      return {
        score: 75,
        feedback: 'AI analysis unavailable',
        strengths: ['Provided a response'],
        improvements: ['Could be more detailed']
      };
    }

    try {
      const prompt = `Evaluate this interview answer on a scale of 0-100.

**Question (${question.type}):** ${question.question}
**Expected Points:** ${question.expectedPoints.join(', ')}
**Candidate's Answer:** ${answer}
**Job Title:** ${jobTitle}

Return JSON:
{
  "score": <number 0-100>,
  "feedback": "Brief feedback",
  "strengths": ["Strength 1", "Strength 2"],
  "improvements": ["Improvement 1", "Improvement 2"]
}`;

      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      const text = response.text();
      
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          score: Math.min(100, Math.max(0, parsed.score || 75)),
          feedback: parsed.feedback || 'Answer evaluated',
          strengths: parsed.strengths || ['Provided a response'],
          improvements: parsed.improvements || ['Could provide more detail']
        };
      }
    } catch (error) {
      console.error('Error scoring single answer:', error);
    }

    return {
      score: 75,
      feedback: 'Answer evaluated',
      strengths: ['Provided a response'],
      improvements: ['Could provide more detail']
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

  // Quick validation of answers
  quickValidation(answers: string[]): {
    isValid: boolean;
    issues: string[];
    averageLength: number;
  } {
    const issues: string[] = [];
    
    // Check if all answers are provided
    const emptyAnswers = answers.filter(a => !a || a.trim().length === 0);
    if (emptyAnswers.length > 0) {
      issues.push(`${emptyAnswers.length} question(s) not answered`);
    }

    // Check average answer length
    const averageLength = answers.reduce((sum, a) => sum + a.length, 0) / answers.length;
    if (averageLength < 50) {
      issues.push('Answers are too short (average < 50 characters)');
    }

    // Check for minimum effort
    const shortAnswers = answers.filter(a => a.length < 30);
    if (shortAnswers.length > answers.length / 2) {
      issues.push('More than half of the answers are very short');
    }

    return {
      isValid: issues.length === 0,
      issues,
      averageLength
    };
  }
}

export const aiInterviewScoringService = new AIInterviewScoringService();
export default aiInterviewScoringService;


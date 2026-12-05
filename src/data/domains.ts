import { BrainCircuit, Blocks, ChartNoAxesCombined, Globe, Network, PenTool, ShieldCheck } from 'lucide-react'
import type { Domain } from './types'

/** The club's technology areas. Add, remove, or reorder entries freely. */
export const domains: readonly Domain[] = [
  {
    id: 'web',
    name: 'Web Development',
    description: 'Designing and building fast, accessible websites and web applications.',
    icon: Globe,
    accent: 'azure',
  },
  {
    id: 'ai',
    name: 'Artificial Intelligence',
    description: 'Exploring machine learning and intelligent systems that learn from data.',
    icon: BrainCircuit,
    accent: 'magenta',
  },
  {
    id: 'security',
    name: 'Cybersecurity',
    description: 'Understanding threats and learning how to protect systems and information.',
    icon: ShieldCheck,
    accent: 'cyan',
  },
  {
    id: 'data',
    name: 'Data Science',
    description: 'Turning raw data into insight through analysis and visualization.',
    icon: ChartNoAxesCombined,
    accent: 'azure',
  },
  {
    id: 'software',
    name: 'Software Engineering',
    description: 'Writing clean, maintainable software and working the way real teams do.',
    icon: Blocks,
    accent: 'magenta',
  },
  {
    id: 'networking',
    name: 'Networking',
    description: 'Learning how devices communicate and how reliable networks are built.',
    icon: Network,
    accent: 'cyan',
  },
  {
    id: 'design',
    name: 'UI/UX Design',
    description: 'Shaping interfaces that are clear, usable, and a pleasure to use.',
    icon: PenTool,
    accent: 'azure',
  },
]

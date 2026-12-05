import type { Project } from './types'

/**
 * Projects shown in the Projects section.
 *
 * Leave the array empty until real projects are ready to publish: the section then
 * shows its "coming soon" state. To add a project, append an entry:
 *
 *   {
 *     id: 'my-project',
 *     title: 'My Project',
 *     description: 'One or two sentences about what it does.',
 *     image: { src: '/projects/my-project.webp', alt: 'Home screen of My Project' }, // optional (file in public/projects/)
 *     technologies: ['React', 'TypeScript'],
 *     github: 'https://github.com/org/repo',  // optional
 *     demo: 'https://my-project.example.com', // optional
 *   }
 */
export const projects: readonly Project[] = []

export const projectsEmptyState = {
  title: 'Projects are on the way.',
  text: 'Work built by Cyber Brains members will be showcased here, together with the technologies behind it.',
}

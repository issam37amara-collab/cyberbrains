import { useCallback, useState } from 'react'
import { Hero } from './components/Hero'
import { LogoIntro } from './components/intro/LogoIntro'
import { Navbar } from './components/Navbar'
import { About } from './components/sections/About'
import { Domains } from './components/sections/Domains'
import { Events } from './components/sections/Events'
import { Footer } from './components/sections/Footer'
import { Join } from './components/sections/Join'
import { Members } from './components/sections/Members'
import { Projects } from './components/sections/Projects'
import { Statistics } from './components/sections/Statistics'
import { shouldPlayIntro } from './lib/intro'

export default function App() {
  const [intro, setIntro] = useState(shouldPlayIntro)
  const endIntro = useCallback(() => setIntro(false), [])

  return (
    <>
      {intro && <LogoIntro onDone={endIntro} />}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-full focus:bg-action focus:px-5 focus:py-2.5 focus:text-action-fg"
      >
        Skip to content
      </a>
      <Navbar />
      <main id="main">
        <Hero />
        <About />
        <Domains />
        <Members />
        <Projects />
        <Events />
        <Statistics />
        <Join />
      </main>
      <Footer />
    </>
  )
}

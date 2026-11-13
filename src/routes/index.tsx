import { createFileRoute } from '@tanstack/react-router'
import { BackgroundRemover } from '../components/BackgroundRemover'

export const Route = createFileRoute('/')({
  component: HomePage,
})

function HomePage() {
  return <BackgroundRemover />
}
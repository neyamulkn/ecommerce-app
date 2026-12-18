import { Moon, Sun } from "lucide-react"
import { useEffect, useState } from "react"

import { Button } from "@backend/components/ui/button"

export function ModeToggle() {
  const [dark, setDark] = useState(
    document.documentElement.classList.contains("dark")
  )

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark)
  }, [dark])

  return (
    <Button variant="ghost" size="icon" onClick={() => setDark(!dark)}>
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </Button>
  )
}

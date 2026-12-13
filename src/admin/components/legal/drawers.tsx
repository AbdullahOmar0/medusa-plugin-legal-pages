import { useState, useEffect } from "react"
import { Button, Drawer, Input, Label, Select } from "@medusajs/ui"
import { LanguageDefinition } from "./types"
import {
  normalizeAdminSlug,
  renderLanguageFlag,
  sanitizeSlugInput,
} from "./languages"

// Why: Extracted Medusa UI Drawers for creating new legal document topics and defining custom
// ISO language codes, keeping form state isolated from the main editor workspace.
// Tricky logic: `isSlugManuallyEdited` tracks whether the user has explicitly edited the slug
// input so auto-slug generation keeps syncing with the title until manually overridden.
// Merchants can also choose the initial language (e.g. 'de' or 'ku') directly so English is never forced.
// TODO: Allow picking an initial publish status (Draft vs Published) inside CreateDocumentDrawer.

interface CreateDocumentDrawerProps {
  open: boolean
  isSaving: boolean
  availableLanguages: LanguageDefinition[]
  defaultLocale?: string
  onOpenChange: (open: boolean) => void
  onCreate: (title: string, slug: string, locale: string) => Promise<void>
}

export const CreateDocumentDrawer = ({
  open,
  isSaving,
  availableLanguages,
  defaultLocale = "en",
  onOpenChange,
  onCreate,
}: CreateDocumentDrawerProps) => {
  const [title, setTitle] = useState("")
  const [slug, setSlug] = useState("")
  const [locale, setLocale] = useState(defaultLocale)
  const [isSlugManuallyEdited, setIsSlugManuallyEdited] = useState(false)

  useEffect(() => {
    if (open) {
      setLocale(defaultLocale)
    } else {
      setTitle("")
      setSlug("")
      setIsSlugManuallyEdited(false)
    }
  }, [open, defaultLocale])

  const handleSubmit = async () => {
    await onCreate(title, slug, locale)
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Header>
          <Drawer.Title>Create New Legal Document</Drawer.Title>
          <Drawer.Description>
            Create a new compliance document in any language (e.g. Impressum, Cancellation Policy)
          </Drawer.Description>
        </Drawer.Header>
        <Drawer.Body className="space-y-4 p-6">
          <div className="space-y-1">
            <Label size="small">Initial Language *</Label>
            <Select value={locale} onValueChange={setLocale}>
              <Select.Trigger>
                <Select.Value placeholder="Select language" />
              </Select.Trigger>
              <Select.Content>
                {availableLanguages.map((lang) => (
                  <Select.Item key={lang.code} value={lang.code}>
                    <span className="inline-flex items-center gap-2">
                      {renderLanguageFlag(lang.code, lang.flag)}
                      <span>{lang.label}</span>
                      <span className="text-xs text-ui-fg-muted font-mono uppercase">
                        ({lang.code})
                      </span>
                    </span>
                  </Select.Item>
                ))}
              </Select.Content>
            </Select>
          </div>
          <div className="space-y-1">
            <Label size="small">Document Title *</Label>
            <Input
              placeholder="e.g. Impressum / Cancellation Policy"
              value={title}
              onChange={(e) => {
                const nextTitle = e.target.value
                setTitle(nextTitle)
                if (!isSlugManuallyEdited) {
                  setSlug(normalizeAdminSlug(nextTitle))
                }
              }}
            />
          </div>
          <div className="space-y-1">
            <Label size="small">URL Slug</Label>
            <Input
              placeholder="e.g. impressum, cancellation-policy"
              value={slug}
              onChange={(e) => {
                setIsSlugManuallyEdited(true)
                setSlug(sanitizeSlugInput(e.target.value))
              }}
              className="font-mono text-xs"
            />
          </div>
        </Drawer.Body>
        <Drawer.Footer className="flex justify-end gap-2 p-6 border-t border-ui-border-base">
          <Drawer.Close asChild>
            <Button variant="secondary">Cancel</Button>
          </Drawer.Close>
          <Button variant="primary" onClick={handleSubmit} isLoading={isSaving}>
            Create Document
          </Button>
        </Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}

interface CustomLanguageDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSave: (code: string, label: string, flag: string) => boolean
}

export const CustomLanguageDrawer = ({
  open,
  onOpenChange,
  onSave,
}: CustomLanguageDrawerProps) => {
  const [code, setCode] = useState("")
  const [label, setLabel] = useState("")
  const [flag, setFlag] = useState("🌐")

  useEffect(() => {
    if (!open) {
      setCode("")
      setLabel("")
      setFlag("🌐")
    }
  }, [open])

  const handleActivate = () => {
    const ok = onSave(code, label, flag)
    if (ok) {
      onOpenChange(false)
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Header>
          <Drawer.Title>Add Custom Language</Drawer.Title>
          <Drawer.Description>
            Define any ISO language code or regional dialect
          </Drawer.Description>
        </Drawer.Header>
        <Drawer.Body className="space-y-4 p-6">
          <div className="space-y-1">
            <Label size="small">ISO Language Code (e.g. da, ro, fa) *</Label>
            <Input
              placeholder="e.g. da"
              value={code}
              onChange={(e) =>
                setCode(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
              }
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label size="small">Display Name *</Label>
            <Input
              placeholder="e.g. Dansk (Danish)"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label size="small">Flag / Symbol</Label>
            <Input
              placeholder="🇩🇰 or 🌐"
              value={flag}
              onChange={(e) => setFlag(e.target.value)}
            />
          </div>
        </Drawer.Body>
        <Drawer.Footer className="flex justify-end gap-2 p-6 border-t border-ui-border-base">
          <Drawer.Close asChild>
            <Button variant="secondary">Cancel</Button>
          </Drawer.Close>
          <Button variant="primary" onClick={handleActivate}>
            Activate Language
          </Button>
        </Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}

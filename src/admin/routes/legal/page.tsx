import { useState, useEffect, useCallback, useMemo, useRef } from "react"
import { defineRouteConfig } from "@medusajs/admin-sdk"
import {
  Container,
  Heading,
  Text,
  Badge,
  StatusBadge,
  Button,
  IconButton,
  Input,
  Label,
  Textarea,
  Switch,
  Tabs,
  DropdownMenu,
  toast,
  usePrompt,
} from "@medusajs/ui"
import {
  DocumentText,
  Plus,
  Trash,
  ArrowPath,
  SquareTwoStack,
  Eye,
  PencilSquare,
  GlobeEurope,
} from "@medusajs/icons"
import {
  DocumentGroup,
  LanguageDefinition,
  LegalPageItem,
} from "../../components/legal/types"
import {
  LOCAL_STORAGE_CUSTOM_LANGUAGES_KEY,
  PRESET_LANGUAGES,
  isRtlLocale,
  normalizeAdminSlug,
  proposeLocalizedSlug,
  renderLanguageFlag,
  sanitizeSlugInput,
} from "../../components/legal/languages"
import { MarkdownPreview } from "../../components/legal/markdown-preview"
import { DocumentTable } from "../../components/legal/document-table"
import {
  CreateDocumentDrawer,
  CustomLanguageDrawer,
} from "../../components/legal/drawers"

export type { LanguageDefinition }
export { renderLanguageFlag }

// Why: Main Admin dashboard screen built with official @medusajs/ui components for managing
// multi-language legal pages, custom document versions, and live Markdown previews.
// Tricky logic: Documents are grouped by `metadata.group_id` (falling back to slug). Keyboard
// shortcut Cmd/Ctrl+S invokes the latest `handleSave` via ref so listeners never go stale.
// TODO: Implement revision comparison modal to view side-by-side diffs between document versions.
const LegalPagesAdmin = () => {
  const prompt = usePrompt()

  const [pages, setPages] = useState<LegalPageItem[]>([])
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null)
  const [selectedLocale, setSelectedLocale] = useState<string>("")
  // Why: Track an explicitly initiated unsaved translation draft separately from `selectedLocale`
  // so deleting a language (including 'en') or reloading the page never resurrects a ghost Draft tab.
  const [draftLocale, setDraftLocale] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [viewMode, setViewMode] = useState<"split" | "edit" | "preview">("split")

  const [customLanguages, setCustomLanguages] = useState<LanguageDefinition[]>(() => {
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_CUSTOM_LANGUAGES_KEY)
      if (!stored) return []
      const parsed: LanguageDefinition[] = JSON.parse(stored)
      const presetCodes = new Set(PRESET_LANGUAGES.map((p) => p.code))
      return parsed.filter((l) => !presetCodes.has(l.code))
    } catch {
      return []
    }
  })

  // Drawer open states
  const [isCreating, setIsCreating] = useState(false)
  const [isAddingCustomLang, setIsAddingCustomLang] = useState(false)

  // Form edit state
  const [formTitle, setFormTitle] = useState("")
  const [formSlug, setFormSlug] = useState("")
  const [formContent, setFormContent] = useState("")
  const [formIsPublished, setFormIsPublished] = useState(true)
  const [formVersion, setFormVersion] = useState("1.0")

  // Why: Fetch all legal documents from the plugin Admin API endpoint.
  const fetchPages = useCallback(async () => {
    setIsLoading(true)
    try {
      const res = await fetch("/admin/legal-pages", {
        credentials: "include",
      })
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      const data = await res.json()
      const fetched: LegalPageItem[] = data.legal_pages || []
      setPages(fetched)

      if (fetched.length > 0) {
        setSelectedGroupId((prev) => {
          const allGroupIds = new Set(
            fetched.map(
              (p) => (p.metadata?.group_id as string | undefined) || p.slug
            )
          )
          if (prev && allGroupIds.has(prev)) {
            return prev
          }
          return (
            (fetched[0].metadata?.group_id as string | undefined) ||
            fetched[0].slug
          )
        })
      } else {
        setSelectedGroupId(null)
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Could not fetch legal pages."
      toast.error("Failed to load", { description: message })
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchPages()
  }, [fetchPages])

  // Why: Resolves language metadata (label, flag, direction) from presets or persisted custom storage.
  const getLanguageDef = useCallback(
    (code: string): LanguageDefinition => {
      const preset = PRESET_LANGUAGES.find((p) => p.code === code)
      if (preset) return preset
      const custom = customLanguages.find((c) => c.code === code)
      if (custom) return custom
      return {
        code,
        label: code.toUpperCase(),
        flag: code === "ku" || code === "ckb" ? "kurdish-flag" : "🌐",
        dir: isRtlLocale(code) ? "rtl" : "ltr",
      }
    },
    [customLanguages]
  )

  const saveCustomLanguages = useCallback((updated: LanguageDefinition[]) => {
    const presetCodes = new Set(PRESET_LANGUAGES.map((p) => p.code))
    const filtered = updated.filter((l) => !presetCodes.has(l.code))
    setCustomLanguages(filtered)
    try {
      localStorage.setItem(LOCAL_STORAGE_CUSTOM_LANGUAGES_KEY, JSON.stringify(filtered))
    } catch (e) {
      console.warn("Failed to persist custom languages to localStorage", e)
    }
  }, [])

  const handleAddPresetLanguage = (preset: LanguageDefinition) => {
    setDraftLocale(preset.code)
    setSelectedLocale(preset.code)
    toast.info(`Draft for '${preset.label}' started`, {
      description: `Create content for ${preset.label} (${preset.code.toUpperCase()}) and click 'Create Translation'.`,
    })
  }

  const handleSaveCustomLanguage = (rawCode: string, rawLabel: string, rawFlag: string): boolean => {
    const code = rawCode.trim().toLowerCase()
    if (!code) {
      toast.error("Code required", {
        description: "Please enter a language code (e.g. 'da', 'ro').",
      })
      return false
    }

    const label = rawLabel.trim() || code.toUpperCase()
    const flag = rawFlag.trim() || "🌐"
    const newLang: LanguageDefinition = {
      code,
      label,
      flag,
      dir: isRtlLocale(code) ? "rtl" : "ltr",
    }

    if (
      !PRESET_LANGUAGES.some((p) => p.code === code) &&
      !customLanguages.some((l) => l.code === code)
    ) {
      saveCustomLanguages([...customLanguages, newLang])
    }

    setDraftLocale(code)
    setSelectedLocale(code)
    toast.success(`Language '${label}' activated`, {
      description: `Language '${code}' is now available as a tab.`,
    })
    return true
  }

  // Why: Group all fetched database rows by `metadata.group_id` (or slug) so all translations
  // of a legal topic stay grouped under one document row.
  const documentGroups = useMemo<DocumentGroup[]>(() => {
    const map = new Map<string, DocumentGroup>()

    pages.forEach((page) => {
      const groupId = (page.metadata?.group_id as string | undefined) || page.slug
      const existing = map.get(groupId)
      if (existing) {
        existing.translations[page.locale] = page
        if (page.is_published) {
          existing.isAnyPublished = true
        }
        if (page.locale === "en") {
          existing.title = page.title
          existing.canonicalSlug = page.slug
        } else if (page.locale === "de" && !existing.translations["en"]) {
          existing.title = page.title
          existing.canonicalSlug = page.slug
        }
      } else {
        map.set(groupId, {
          groupId,
          canonicalSlug: page.slug,
          title: page.title,
          translations: {
            [page.locale]: page,
          },
          isAnyPublished: page.is_published,
        })
      }
    })

    const order = ["imprint", "privacy-policy", "terms", "impressum", "datenschutz", "agb"]
    return Array.from(map.values()).sort((a, b) => {
      const aIndex = order.indexOf(a.groupId)
      const bIndex = order.indexOf(b.groupId)
      if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex
      if (aIndex !== -1) return -1
      if (bIndex !== -1) return 1
      return a.groupId.localeCompare(b.groupId)
    })
  }, [pages])

  const activeGroup = useMemo(() => {
    return documentGroups.find((g) => g.groupId === selectedGroupId) || null
  }, [documentGroups, selectedGroupId])

  // Why: Pick the best existing fallback locale for a group when loading, switching groups,
  // cancelling a draft, or deleting a translation so non-English stores never get forced onto 'en'.
  const pickFallbackLocale = useCallback((group: DocumentGroup | null, excludeLocale?: string) => {
    if (!group) return ""
    const locales = Object.keys(group.translations).filter((l) => l !== excludeLocale)
    if (locales.includes("en")) return "en"
    if (locales.includes("de")) return "de"
    return locales[0] || ""
  }, [])

  // Why: Ensure `selectedLocale` always points to an actual saved translation (or the active `draftLocale`)
  // whenever `activeGroup` changes (e.g. initial load after fetchPages or deleting the last translation of a group).
  useEffect(() => {
    if (!activeGroup) return
    const hasSelectedTranslation = Boolean(selectedLocale && activeGroup.translations[selectedLocale])
    const isActiveDraft = Boolean(draftLocale && selectedLocale === draftLocale)
    if (!hasSelectedTranslation && !isActiveDraft) {
      const nextLocale = pickFallbackLocale(activeGroup)
      if (nextLocale && nextLocale !== selectedLocale) {
        setSelectedLocale(nextLocale)
      }
    }
  }, [activeGroup, selectedLocale, draftLocale, pickFallbackLocale])

  const activePage = useMemo(() => {
    if (!activeGroup) return null
    return activeGroup.translations[selectedLocale] || null
  }, [activeGroup, selectedLocale])

  const referencePage = useMemo(() => {
    if (!activeGroup) return null
    return (
      activeGroup.translations["en"] ||
      activeGroup.translations["de"] ||
      Object.values(activeGroup.translations)[0] ||
      null
    )
  }, [activeGroup])

  const currentLangDef = useMemo(() => {
    return getLanguageDef(selectedLocale)
  }, [getLanguageDef, selectedLocale])

  const currentDir = currentLangDef.dir || (isRtlLocale(selectedLocale) ? "rtl" : "ltr")

  // Why: Render ONLY saved translations of the active document plus an explicitly opened `draftLocale`.
  // Tricky logic: Never forces 'en' into the tab bar so German+Kurdish (or any other subset) stays clean.
  const visibleTabs = useMemo<LanguageDefinition[]>(() => {
    if (!activeGroup) return []
    const map = new Map<string, LanguageDefinition>()

    Object.keys(activeGroup.translations).forEach((loc) => {
      map.set(loc, getLanguageDef(loc))
    })

    if (draftLocale && !map.has(draftLocale)) {
      map.set(draftLocale, getLanguageDef(draftLocale))
    }

    const priority = ["en", "de", "ku", "ckb"]
    return Array.from(map.values()).sort((a, b) => {
      const aIdx = priority.indexOf(a.code)
      const bIdx = priority.indexOf(b.code)
      if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx
      if (aIdx !== -1) return -1
      if (bIdx !== -1) return 1
      return a.label.localeCompare(b.label)
    })
  }, [activeGroup, getLanguageDef, draftLocale])

  // Why: Full catalog of preset + custom languages for the CreateDocumentDrawer selector and Add Language menu.
  const allCatalogLanguages = useMemo(() => {
    const catalog = [...PRESET_LANGUAGES]
    customLanguages.forEach((cl) => {
      if (!catalog.some((p) => p.code === cl.code)) {
        catalog.push(cl)
      }
    })
    return catalog
  }, [customLanguages])

  const availableLanguagesToAdd = useMemo(() => {
    if (!activeGroup) return []
    const existingLocales = new Set(Object.keys(activeGroup.translations))
    if (draftLocale) {
      existingLocales.add(draftLocale)
    }
    return allCatalogLanguages.filter((l) => !existingLocales.has(l.code))
  }, [activeGroup, allCatalogLanguages, draftLocale])

  // Why: Clear any open unsaved draft when switching document groups or clicking another saved language tab.
  const handleSelectGroup = useCallback(
    (groupId: string) => {
      setDraftLocale(null)
      setSelectedGroupId(groupId)
      const nextGroup = documentGroups.find((g) => g.groupId === groupId) || null
      if (nextGroup && !nextGroup.translations[selectedLocale]) {
        setSelectedLocale(pickFallbackLocale(nextGroup))
      }
    },
    [documentGroups, selectedLocale, pickFallbackLocale]
  )

  const handleTabChange = useCallback(
    (nextLocale: string) => {
      setSelectedLocale(nextLocale)
      if (draftLocale && nextLocale !== draftLocale) {
        setDraftLocale(null)
      }
    },
    [draftLocale]
  )

  useEffect(() => {
    if (activePage) {
      setFormTitle(activePage.title)
      setFormSlug(activePage.slug)
      setFormContent(activePage.content)
      setFormIsPublished(activePage.is_published)
      setFormVersion(activePage.version || "1.0")
    } else if (activeGroup) {
      const defaultTitle = referencePage
        ? `${referencePage.title} (${currentLangDef.label})`
        : activeGroup.title
      setFormTitle(defaultTitle)
      setFormSlug(proposeLocalizedSlug(activeGroup, selectedLocale))
      setFormContent("")
      setFormIsPublished(true)
      setFormVersion(referencePage?.version || "1.0")
    }
  }, [activePage, activeGroup, selectedLocale, referencePage, currentLangDef])

  const hasChanges = useMemo(() => {
    if (!activeGroup) return false
    if (!activePage) {
      return (
        formContent.trim().length > 0 ||
        formSlug.trim().length > 0 ||
        (formTitle.trim().length > 0 &&
          formTitle !== `${referencePage?.title} (${currentLangDef.label})`)
      )
    }
    return (
      formTitle !== activePage.title ||
      formSlug !== activePage.slug ||
      formContent !== activePage.content ||
      formIsPublished !== activePage.is_published ||
      formVersion !== activePage.version
    )
  }, [
    activeGroup,
    activePage,
    formTitle,
    formSlug,
    formContent,
    formIsPublished,
    formVersion,
    referencePage,
    currentLangDef,
  ])

  const handleCopyReferenceBaseline = () => {
    if (!referencePage) return
    setFormContent(referencePage.content)
    toast.info("Template copied", {
      description: `Content from ${referencePage.locale.toUpperCase()} was inserted into the editor.`,
    })
  }

  const handleCopyStoreEndpoint = async () => {
    if (!activeGroup) return
    const endpoint = `/store/legal-pages/${formSlug || activeGroup.canonicalSlug}?locale=${selectedLocale}`
    try {
      await navigator.clipboard.writeText(endpoint)
      toast.success("Store API path copied", {
        description: `${endpoint} (send with header 'x-publishable-api-key')`,
      })
    } catch {
      toast.info("Store API path", {
        description: `${endpoint} (requires 'x-publishable-api-key' header)`,
      })
    }
  }

  const handleSave = useCallback(async () => {
    if (!activeGroup || isSaving) return
    if (!formTitle.trim()) {
      toast.error("Title required", { description: "Please enter a document title." })
      return
    }

    const cleanSlug = normalizeAdminSlug(formSlug.trim() || formTitle.trim())
    if (!cleanSlug) {
      toast.error("URL slug required", { description: "Please enter a valid URL slug." })
      return
    }

    const cleanVersion = formVersion.trim() || "1.0"

    setIsSaving(true)
    try {
      if (activePage) {
        const res = await fetch(`/admin/legal-pages/${activePage.id}`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: formTitle.trim(),
            slug: cleanSlug,
            content: formContent,
            locale: selectedLocale,
            is_published: formIsPublished,
            version: cleanVersion,
            metadata: {
              ...(activePage.metadata || {}),
              group_id: activeGroup.groupId,
            },
          }),
        })

        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          throw new Error(err.message || `HTTP ${res.status}`)
        }

        toast.success("Successfully saved", {
          description: `'${formTitle}' (${cleanSlug} · ${selectedLocale.toUpperCase()} · v${cleanVersion}) was updated.`,
        })
      } else {
        const res = await fetch("/admin/legal-pages", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: formTitle.trim(),
            slug: cleanSlug,
            content: formContent || `# ${formTitle.trim()}\n\nInsert content here...`,
            locale: selectedLocale,
            is_published: formIsPublished,
            version: cleanVersion,
            metadata: {
              group_id: activeGroup.groupId,
            },
          }),
        })

        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          throw new Error(err.message || `HTTP ${res.status}`)
        }

        toast.success("Translation created", {
          description: `'${formTitle}' (${cleanSlug} · ${selectedLocale.toUpperCase()}) was successfully created.`,
        })
        setDraftLocale(null)
      }

      await fetchPages()
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to save."
      toast.error("Save failed", { description: message })
    } finally {
      setIsSaving(false)
    }
  }, [
    activeGroup,
    activePage,
    fetchPages,
    formContent,
    formIsPublished,
    formSlug,
    formTitle,
    formVersion,
    isSaving,
    selectedLocale,
  ])

  // Why: Support Cmd+S / Ctrl+S keyboard shortcut documented in README for rapid compliance editing.
  // Tricky logic: Store latest save callback and saveability in refs so the global listener is registered once.
  const saveRef = useRef(handleSave)
  const canSaveRef = useRef(false)
  saveRef.current = handleSave
  canSaveRef.current = Boolean(activeGroup && !isSaving && (hasChanges || !activePage))

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault()
        if (canSaveRef.current) {
          void saveRef.current()
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  const handleDiscard = () => {
    if (activePage) {
      setFormTitle(activePage.title)
      setFormSlug(activePage.slug)
      setFormContent(activePage.content)
      setFormIsPublished(activePage.is_published)
      setFormVersion(activePage.version)
    } else if (activeGroup) {
      setDraftLocale(null)
      setSelectedLocale(pickFallbackLocale(activeGroup, selectedLocale))
      setFormContent("")
    }
  }

  const handleCreateNew = async (rawTitle: string, rawSlug: string, rawLocale: string) => {
    const trimmedTitle = rawTitle.trim()
    if (!trimmedTitle) {
      toast.error("Title required", { description: "Please enter a title." })
      return
    }

    const derivedSlug = normalizeAdminSlug(rawSlug.trim() || trimmedTitle)
    if (!derivedSlug) {
      toast.error("Valid URL slug required", {
        description: "Please provide alphanumeric characters for the title or slug.",
      })
      return
    }

    const targetLocale = rawLocale.trim().toLowerCase() || "en"

    setIsSaving(true)
    try {
      const res = await fetch("/admin/legal-pages", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmedTitle,
          slug: derivedSlug,
          content: `# ${trimmedTitle}\n\nInsert legal text here...`,
          locale: targetLocale,
          is_published: true,
          version: "1.0",
          metadata: {
            group_id: derivedSlug,
          },
        }),
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message || `HTTP ${res.status}`)
      }

      toast.success("Page created", { description: `'${trimmedTitle}' has been created.` })
      setIsCreating(false)
      setDraftLocale(null)
      await fetchPages()
      setSelectedGroupId(derivedSlug)
      setSelectedLocale(targetLocale)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to create page."
      toast.error("Creation failed", { description: message })
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!activePage) return
    const isOnlyTranslation = Object.keys(activeGroup?.translations || {}).length <= 1

    const confirmed = await prompt({
      title: isOnlyTranslation ? "Delete Document" : "Delete Translation",
      description: isOnlyTranslation
        ? `Are you sure you want to permanently delete '${activePage.title}'?`
        : `Are you sure you want to delete the '${activePage.title}' (${selectedLocale.toUpperCase()}) translation? Other language versions will remain intact.`,
      confirmText: "Delete",
      cancelText: "Cancel",
    })

    if (!confirmed) return

    setIsSaving(true)
    try {
      const res = await fetch(`/admin/legal-pages/${activePage.id}`, {
        method: "DELETE",
        credentials: "include",
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)

      toast.success("Deleted", { description: `'${activePage.title}' has been removed.` })

      const deletedLocale = selectedLocale
      setDraftLocale(null)
      setSelectedLocale(pickFallbackLocale(activeGroup, deletedLocale))
      await fetchPages()
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to delete page."
      toast.error("Delete failed", { description: message })
    } finally {
      setIsSaving(false)
    }
  }

  const insertMarkdownSnippet = (snippet: string) => {
    setFormContent((prev) => (prev ? `${prev}\n${snippet}` : snippet))
  }

  return (
    <div className="flex flex-col gap-6 p-8 max-w-7xl mx-auto">
      {/* 1. Header Section */}
      <Container className="divide-y p-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-ui-bg-subtle text-ui-fg-subtle border border-ui-border-base">
              <DocumentText className="h-5 w-5 text-ui-fg-interactive" />
            </div>
            <div>
              <Heading level="h1" className="text-xl font-semibold text-ui-fg-base">
                Legal Pages & Compliance
              </Heading>
              <Text size="small" className="text-ui-fg-subtle mt-0.5">
                Centralized management of Legal Notice, Privacy Policy, and Terms for web store and
                mobile app.
              </Text>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              size="small"
              onClick={() => setIsCreating(true)}
              className="gap-1.5"
            >
              <Plus /> New Document
            </Button>
            <IconButton
              variant="transparent"
              size="small"
              onClick={fetchPages}
              isLoading={isLoading}
              title="Refresh"
            >
              <ArrowPath />
            </IconButton>
          </div>
        </div>
      </Container>

      {/* 2. Documents Table Section */}
      <DocumentTable
        documentGroups={documentGroups}
        selectedGroupId={selectedGroupId}
        isLoading={isLoading}
        getLanguageDef={getLanguageDef}
        onSelectGroup={handleSelectGroup}
        onOpenCreate={() => setIsCreating(true)}
      />

      {/* 3. Detail & Translation Editor Section */}
      {activeGroup && (
        <Container className="divide-y p-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-6 py-4">
            <div>
              <div className="flex items-center gap-2">
                <Heading level="h2">{activeGroup.title}</Heading>
                <code className="text-xs bg-ui-bg-subtle text-ui-fg-muted px-1.5 py-0.5 rounded font-mono">
                  /{formSlug || activeGroup.canonicalSlug}
                </code>
              </div>
              <Text size="small" className="text-ui-fg-subtle mt-0.5">
                Select a language tab or add a new translation · Press Cmd/Ctrl+S to save
              </Text>
            </div>

            <div className="flex items-center gap-2">
              {activePage && (
                <Button variant="danger" size="small" onClick={handleDelete} disabled={isSaving}>
                  <Trash /> Delete version
                </Button>
              )}
              {hasChanges && (
                <Button
                  variant="secondary"
                  size="small"
                  onClick={handleDiscard}
                  disabled={isSaving}
                >
                  Discard
                </Button>
              )}
              <Button
                variant="primary"
                size="small"
                onClick={handleSave}
                isLoading={isSaving}
                disabled={!hasChanges && Boolean(activePage)}
              >
                {activePage ? "Save" : "Create Translation"}
              </Button>
            </div>
          </div>

          {/* Language Tabs + Add Language Dropdown */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-3 bg-ui-bg-subtle/30">
            <Tabs value={selectedLocale} onValueChange={handleTabChange}>
              <Tabs.List>
                {visibleTabs.map((lang) => {
                  const trans = activeGroup.translations[lang.code]
                  const exists = Boolean(trans)
                  return (
                    <Tabs.Trigger key={lang.code} value={lang.code} className="gap-2 items-center">
                      {renderLanguageFlag(lang.code, lang.flag)}
                      <span>{lang.label}</span>
                      {exists ? (
                        <StatusBadge color={trans.is_published ? "green" : "grey"} />
                      ) : (
                        <Badge size="small" color="orange">
                          Draft
                        </Badge>
                      )}
                    </Tabs.Trigger>
                  )
                })}
              </Tabs.List>
            </Tabs>

            <DropdownMenu>
              <DropdownMenu.Trigger asChild>
                <Button variant="secondary" size="small" className="gap-1.5">
                  <Plus /> Add Language
                </Button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Content align="end">
                <DropdownMenu.Label>Select Language</DropdownMenu.Label>
                <DropdownMenu.Group>
                  {availableLanguagesToAdd.length === 0 ? (
                    <div className="p-2 text-xs text-ui-fg-muted italic">
                      All languages have been added
                    </div>
                  ) : (
                    availableLanguagesToAdd.map((preset) => (
                      <DropdownMenu.Item
                        key={preset.code}
                        onClick={() => handleAddPresetLanguage(preset)}
                        className="gap-2 items-center"
                      >
                        {renderLanguageFlag(preset.code, preset.flag)}
                        <span>{preset.label}</span>
                        <Text
                          size="xsmall"
                          className="text-ui-fg-muted font-mono uppercase ml-auto"
                        >
                          {preset.code}
                        </Text>
                      </DropdownMenu.Item>
                    ))
                  )}
                </DropdownMenu.Group>
                <DropdownMenu.Separator />
                <DropdownMenu.Item
                  onClick={() => setIsAddingCustomLang(true)}
                  className="gap-2 items-center"
                >
                  <GlobeEurope /> Define custom language (ISO)...
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu>
          </div>

          {/* Missing translation banner (only shown for an explicitly initiated unsaved language draft) */}
          {!activePage && Boolean(draftLocale && selectedLocale === draftLocale) && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 bg-ui-bg-subtle/80">
              <div>
                <div className="flex items-center gap-1.5 font-semibold text-ui-fg-base">
                  {renderLanguageFlag(currentLangDef.code, currentLangDef.flag)}
                  <Text size="small" className="font-semibold text-ui-fg-base">
                    {currentLangDef.label} ({selectedLocale.toUpperCase()}) has not been created yet
                  </Text>
                </div>
                <Text size="small" className="text-ui-fg-subtle mt-0.5">
                  You can copy the reference template as a translation aid or start writing directly.
                </Text>
              </div>
              <div className="flex items-center gap-2">
                {referencePage && (
                  <Button variant="secondary" size="small" onClick={handleCopyReferenceBaseline}>
                    {renderLanguageFlag(
                      referencePage.locale,
                      getLanguageDef(referencePage.locale).flag
                    )}{" "}
                    Copy {referencePage.locale.toUpperCase()} Template
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="small"
                  onClick={() => {
                    setDraftLocale(null)
                    setSelectedLocale(pickFallbackLocale(activeGroup, selectedLocale))
                  }}
                  title="Discard this draft and close tab"
                >
                  Cancel Draft
                </Button>
                <Button variant="primary" size="small" onClick={handleSave} isLoading={isSaving}>
                  Create Translation
                </Button>
              </div>
            </div>
          )}

          {/* Form Fields: Title, Slug, Version, Publish Switch, Copy Store API */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 p-6">
            <div className="md:col-span-4 space-y-1">
              <div className="flex items-center gap-1.5">
                <Label size="small">Title ({currentLangDef.label})</Label>
                {renderLanguageFlag(currentLangDef.code, currentLangDef.flag)}
              </div>
              <Input
                dir={currentDir}
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="e.g. Legal Notice / Imprint"
              />
            </div>

            <div className="md:col-span-3 space-y-1">
              <div className="flex items-center justify-between">
                <Label size="small">URL Slug (unique)</Label>
                <Text size="xsmall" className="text-ui-fg-muted font-mono">
                  /{formSlug.trim() || "slug"}
                </Text>
              </div>
              <Input
                value={formSlug}
                onChange={(e) => setFormSlug(sanitizeSlugInput(e.target.value))}
                placeholder="e.g. imprint, privacy-policy"
                className="font-mono text-xs"
              />
            </div>

            <div className="md:col-span-2 space-y-1">
              <Label size="small">Version</Label>
              <Input
                value={formVersion}
                onChange={(e) => setFormVersion(e.target.value)}
                placeholder="1.0"
                className="font-mono text-xs"
              />
            </div>

            <div className="md:col-span-3 flex items-center justify-between sm:justify-end gap-3 pt-6">
              <div className="flex items-center gap-2">
                <Switch
                  checked={formIsPublished}
                  onCheckedChange={setFormIsPublished}
                  id="pub-switch"
                />
                <Label htmlFor="pub-switch" size="small" className="cursor-pointer">
                  {formIsPublished ? "Published" : "Draft"}
                </Label>
              </div>

              <Button
                variant="transparent"
                size="small"
                onClick={handleCopyStoreEndpoint}
                className="gap-1 px-2 text-xs text-ui-fg-interactive"
                title="Copy Store API Endpoint (requires x-publishable-api-key header)"
              >
                <SquareTwoStack className="h-3.5 w-3.5" /> API
              </Button>
            </div>
          </div>

          {/* Editor Toolbar & View Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-2.5 bg-ui-bg-subtle/40 border-t border-ui-border-base">
            <div className="flex flex-wrap items-center gap-1">
              <Text size="small" className="text-ui-fg-muted mr-1 font-medium">
                Insert:
              </Text>
              <Button
                variant="transparent"
                size="small"
                className="h-7 px-2 text-xs"
                onClick={() => insertMarkdownSnippet("## Section Heading")}
              >
                H2
              </Button>
              <Button
                variant="transparent"
                size="small"
                className="h-7 px-2 text-xs"
                onClick={() => insertMarkdownSnippet("### Subsection")}
              >
                H3
              </Button>
              <Button
                variant="transparent"
                size="small"
                className="h-7 px-2 text-xs font-bold"
                onClick={() => insertMarkdownSnippet("**Important Note:**")}
              >
                Bold
              </Button>
              <Button
                variant="transparent"
                size="small"
                className="h-7 px-2 text-xs"
                onClick={() => insertMarkdownSnippet("- Item 1\n- Item 2")}
              >
                • List
              </Button>
              <Button
                variant="transparent"
                size="small"
                className="h-7 px-2 text-xs"
                onClick={() => insertMarkdownSnippet("---")}
              >
                Divider
              </Button>
            </div>

            <div className="flex items-center gap-1 bg-ui-bg-base border border-ui-border-base rounded-md p-0.5">
              <Button
                size="small"
                variant={viewMode === "split" ? "secondary" : "transparent"}
                className="h-6 px-2 text-xs gap-1"
                onClick={() => setViewMode("split")}
              >
                <PencilSquare className="h-3 w-3" /> Split
              </Button>
              <Button
                size="small"
                variant={viewMode === "edit" ? "secondary" : "transparent"}
                className="h-6 px-2 text-xs gap-1"
                onClick={() => setViewMode("edit")}
              >
                <PencilSquare className="h-3 w-3" /> Editor
              </Button>
              <Button
                size="small"
                variant={viewMode === "preview" ? "secondary" : "transparent"}
                className="h-6 px-2 text-xs gap-1"
                onClick={() => setViewMode("preview")}
              >
                <Eye className="h-3 w-3" /> Preview
              </Button>
            </div>
          </div>

          {/* Main Content Workspace */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 p-6">
            {(viewMode === "split" || viewMode === "edit") && (
              <div
                className={
                  viewMode === "split" ? "md:col-span-6 space-y-2" : "md:col-span-12 space-y-2"
                }
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Label size="small">Markdown Text</Label>
                    <Badge size="small" color="grey" className="gap-1 items-center">
                      {renderLanguageFlag(selectedLocale, currentLangDef.flag)}
                      <span>{selectedLocale.toUpperCase()}</span>
                    </Badge>
                    {currentDir === "rtl" && (
                      <Badge size="small" color="blue">
                        RTL
                      </Badge>
                    )}
                  </div>
                  <Text size="xsmall" className="text-ui-fg-muted font-mono">
                    {formContent.length} chars · ~{formContent.split(/\s+/).filter(Boolean).length}{" "}
                    words
                  </Text>
                </div>
                <Textarea
                  dir={currentDir}
                  value={formContent}
                  onChange={(e) => setFormContent(e.target.value)}
                  placeholder="# Heading..."
                  rows={20}
                  className="font-mono text-xs leading-relaxed w-full resize-y min-h-[420px]"
                />
              </div>
            )}

            {(viewMode === "split" || viewMode === "preview") && (
              <div
                className={
                  viewMode === "split" ? "md:col-span-6 space-y-2" : "md:col-span-12 space-y-2"
                }
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Label size="small">Preview ({currentLangDef.label})</Label>
                    {renderLanguageFlag(currentLangDef.code, currentLangDef.flag)}
                  </div>
                  <Badge size="small" color="grey">
                    Customer View
                  </Badge>
                </div>
                <MarkdownPreview content={formContent} dir={currentDir} />
              </div>
            )}
          </div>
        </Container>
      )}

      {/* 4. Drawers */}
      <CreateDocumentDrawer
        open={isCreating}
        isSaving={isSaving}
        availableLanguages={allCatalogLanguages}
        defaultLocale={selectedLocale || "de"}
        onOpenChange={setIsCreating}
        onCreate={handleCreateNew}
      />

      <CustomLanguageDrawer
        open={isAddingCustomLang}
        onOpenChange={setIsAddingCustomLang}
        onSave={handleSaveCustomLanguage}
      />
    </div>
  )
}

// Why: Medusa v2 Admin Route Configuration adding this page to the main navigation menu.
export const config = defineRouteConfig({
  label: "Legal Pages",
  icon: DocumentText,
  rank: 25,
})

export default LegalPagesAdmin

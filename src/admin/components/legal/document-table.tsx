import { Badge, Button, Container, Heading, StatusBadge, Table, Text, clx } from "@medusajs/ui"
import { DocumentText, Plus } from "@medusajs/icons"
import { DocumentGroup, LanguageDefinition } from "./types"
import { renderLanguageFlag } from "./languages"

// Why: Dedicated table component listing all grouped legal documents and their available translations
// so the main route component stays focused on workspace state and orchestration.
// TODO: Add quick search/filter input when a store manages many compliance topics.

interface DocumentTableProps {
  documentGroups: DocumentGroup[]
  selectedGroupId: string | null
  isLoading: boolean
  getLanguageDef: (code: string) => LanguageDefinition
  onSelectGroup: (groupId: string) => void
  onOpenCreate: () => void
}

export const DocumentTable = ({
  documentGroups,
  selectedGroupId,
  isLoading,
  getLanguageDef,
  onSelectGroup,
  onOpenCreate,
}: DocumentTableProps) => {
  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <div>
          <Heading level="h2">Documents</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Select a legal document from the list to manage its translations
          </Text>
        </div>
        <Badge color="grey" size="small">
          {documentGroups.length} {documentGroups.length === 1 ? "Document" : "Documents"}
        </Badge>
      </div>

      {documentGroups.length === 0 && !isLoading ? (
        <div className="p-12 text-center">
          <Text size="small" className="text-ui-fg-subtle mb-4">
            No legal documents created yet. Start by creating your first document (e.g. Terms of
            Service, Privacy Policy).
          </Text>
          <Button variant="primary" size="small" onClick={onOpenCreate} className="gap-1.5">
            <Plus /> Create First Document
          </Button>
        </div>
      ) : (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.HeaderCell>Title</Table.HeaderCell>
              <Table.HeaderCell>URL Slug</Table.HeaderCell>
              <Table.HeaderCell>Languages</Table.HeaderCell>
              <Table.HeaderCell>Status</Table.HeaderCell>
              <Table.HeaderCell className="text-right">Action</Table.HeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {documentGroups.map((group) => {
              const isSelected = group.groupId === selectedGroupId
              return (
                <Table.Row
                  key={group.groupId}
                  onClick={() => onSelectGroup(group.groupId)}
                  className={clx("cursor-pointer transition-colors", {
                    "bg-ui-bg-subtle-hover": isSelected,
                  })}
                >
                  <Table.Cell className="font-medium text-ui-fg-base">
                    <div className="flex items-center gap-2">
                      <DocumentText className="text-ui-fg-muted h-4 w-4" />
                      <span>{group.title}</span>
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex flex-col gap-0.5">
                      <code className="text-xs bg-ui-bg-subtle text-ui-fg-subtle px-1.5 py-0.5 rounded font-mono w-fit">
                        /{group.canonicalSlug}
                      </code>
                      {Object.keys(group.translations).length > 1 && (
                        <span className="text-[10px] text-ui-fg-muted font-mono">
                          {Object.values(group.translations)
                            .map((t) => `${t.locale}: /${t.slug}`)
                            .join(" · ")}
                        </span>
                      )}
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {Object.entries(group.translations).map(([locale, trans]) => {
                        if (!trans) return null
                        const langDef = getLanguageDef(locale)
                        return (
                          <Badge
                            key={locale}
                            color={trans.is_published ? "green" : "grey"}
                            size="small"
                            className="gap-1 items-center"
                            title={`${langDef.label} (${trans.is_published ? "Published" : "Draft"})`}
                          >
                            {renderLanguageFlag(locale, langDef.flag)}
                            <span>{locale.toUpperCase()}</span>
                          </Badge>
                        )
                      })}
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    <StatusBadge color={group.isAnyPublished ? "green" : "grey"}>
                      {group.isAnyPublished ? "Active" : "Draft"}
                    </StatusBadge>
                  </Table.Cell>
                  <Table.Cell className="text-right">
                    <Button
                      size="small"
                      variant={isSelected ? "primary" : "secondary"}
                      onClick={(e) => {
                        e.stopPropagation()
                        onSelectGroup(group.groupId)
                      }}
                    >
                      {isSelected ? "Selected" : "Edit"}
                    </Button>
                  </Table.Cell>
                </Table.Row>
              )
            })}
          </Table.Body>
        </Table>
      )}
    </Container>
  )
}

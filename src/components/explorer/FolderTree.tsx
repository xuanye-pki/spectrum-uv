import { useMemo, useRef, type KeyboardEvent } from 'react';
import { Box, IconButton, Tooltip, Typography } from '@mui/material';
import { ChevronDown, ChevronRight, Folder, FolderOpen } from 'lucide-react';
import type { FolderTreeNode } from '@/schemas/methodSchema';

interface FolderTreeProps {
  nodes: FolderTreeNode[];
  selectedId: string;
  expandedIds: ReadonlySet<string>;
  onSelect: (folderId: string) => void;
  onToggleExpand: (folderId: string) => void;
  counts?: ReadonlyMap<string, number>;
  compact?: boolean;
}

interface VisibleNodeMeta {
  node: FolderTreeNode;
  parentId: string | null;
}

const INDENT_STEP_PX = 14;
const BASE_PADDING_PX = 6;

export function FolderTree({
  nodes,
  selectedId,
  expandedIds,
  onSelect,
  onToggleExpand,
  counts,
  compact = false,
}: FolderTreeProps) {
  const itemRefs = useRef<Map<string, HTMLDivElement | null>>(new Map());

  // Flat list of currently visible nodes in visual order for roving keyboard navigation
  const visibleNodes = useMemo<VisibleNodeMeta[]>(() => {
    const out: VisibleNodeMeta[] = [];
    const visit = (items: FolderTreeNode[], parentId: string | null) => {
      for (const node of items) {
        out.push({ node, parentId });
        if (node.children.length > 0 && expandedIds.has(node.folder.id)) {
          visit(node.children, node.folder.id);
        }
      }
    };
    visit(nodes, null);
    return out;
  }, [nodes, expandedIds]);

  const tabbableId = useMemo(() => {
    if (visibleNodes.some((item) => item.node.folder.id === selectedId)) {
      return selectedId;
    }
    return visibleNodes[0]?.node.folder.id ?? '';
  }, [visibleNodes, selectedId]);

  const focusNode = (id: string) => {
    itemRefs.current.get(id)?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>, node: FolderTreeNode) => {
    const index = visibleNodes.findIndex((item) => item.node.folder.id === node.folder.id);
    if (index === -1) return;

    const hasChildren = node.children.length > 0;
    const isExpanded = hasChildren && expandedIds.has(node.folder.id);

    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault();
        const next = visibleNodes[index + 1];
        if (next) focusNode(next.node.folder.id);
        break;
      }
      case 'ArrowUp': {
        event.preventDefault();
        const prev = visibleNodes[index - 1];
        if (prev) focusNode(prev.node.folder.id);
        break;
      }
      case 'ArrowRight': {
        event.preventDefault();
        if (hasChildren) {
          if (!isExpanded) {
            onToggleExpand(node.folder.id);
          } else if (node.children[0]) {
            focusNode(node.children[0].folder.id);
          }
        }
        break;
      }
      case 'ArrowLeft': {
        event.preventDefault();
        if (hasChildren && isExpanded) {
          onToggleExpand(node.folder.id);
        } else {
          const parentId = visibleNodes[index].parentId;
          if (parentId) focusNode(parentId);
        }
        break;
      }
      case 'Home': {
        event.preventDefault();
        const first = visibleNodes[0];
        if (first) focusNode(first.node.folder.id);
        break;
      }
      case 'End': {
        event.preventDefault();
        const last = visibleNodes[visibleNodes.length - 1];
        if (last) focusNode(last.node.folder.id);
        break;
      }
      case 'Enter':
      case ' ': {
        event.preventDefault();
        onSelect(node.folder.id);
        break;
      }
      default:
        break;
    }
  };

  const renderNode = (node: FolderTreeNode) => {
    const { folder, depth, children, path } = node;
    const hasChildren = children.length > 0;
    const isExpanded = hasChildren && expandedIds.has(folder.id);
    const isSelected = selectedId === folder.id;
    const count = counts?.get(folder.id);

    return (
      <Box key={folder.id} role="none">
        <Box
          ref={(el: HTMLDivElement | null) => {
            if (el) {
              itemRefs.current.set(folder.id, el);
            } else {
              itemRefs.current.delete(folder.id);
            }
          }}
          role="treeitem"
          aria-expanded={hasChildren ? isExpanded : undefined}
          aria-selected={isSelected}
          aria-level={depth + 1}
          tabIndex={folder.id === tabbableId ? 0 : -1}
          onClick={() => onSelect(folder.id)}
          onDoubleClick={() => {
            if (hasChildren) onToggleExpand(folder.id);
          }}
          onKeyDown={(e) => handleKeyDown(e, node)}
          sx={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            gap: 0.5,
            minHeight: compact ? 26 : 'var(--wb-tree-row, 28px)',
            pl: `${BASE_PADDING_PX + depth * INDENT_STEP_PX}px`,
            pr: 1,
            py: 0.25,
            mb: '2px',
            borderRadius: 'var(--wb-radius)',
            cursor: 'pointer',
            userSelect: 'none',
            color: isSelected ? 'var(--wb-accent)' : 'var(--wb-text)',
            bgcolor: isSelected ? 'var(--wb-selection)' : 'transparent',
            transition: 'background-color 100ms ease-out',
            '&:hover': {
              bgcolor: isSelected ? 'var(--wb-selection)' : 'action.hover',
            },
            '&:focus-visible': {
              outline: 'var(--wb-focus-ring, 2px) solid var(--wb-focus)',
              outlineOffset: '-2px',
            },
            '&::before': isSelected
              ? {
                  content: '""',
                  position: 'absolute',
                  left: 0,
                  top: 4,
                  bottom: 4,
                  width: 2,
                  borderRadius: 1,
                  bgcolor: 'var(--wb-accent)',
                }
              : undefined,
          }}
        >
          {/* Subtle hierarchy guide lines */}
          {depth > 0 &&
            Array.from({ length: depth }, (_, level) => (
              <Box
                key={level}
                aria-hidden="true"
                sx={{
                  position: 'absolute',
                  left: `${BASE_PADDING_PX + level * INDENT_STEP_PX + 8}px`,
                  top: 0,
                  bottom: 0,
                  width: '1px',
                  bgcolor: 'var(--wb-rule)',
                  pointerEvents: 'none',
                }}
              />
            ))}

          {/* Expand/collapse chevron or alignment spacer */}
          {hasChildren ? (
            <IconButton
              size="small"
              tabIndex={-1}
              aria-label={isExpanded ? `Collapse ${folder.name}` : `Expand ${folder.name}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand(folder.id);
              }}
              sx={{
                width: 18,
                height: 18,
                p: 0,
                flexShrink: 0,
                color: isSelected ? 'var(--wb-accent)' : 'var(--wb-muted)',
                '&:hover': { bgcolor: 'action.selected' },
              }}
            >
              {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            </IconButton>
          ) : (
            <Box sx={{ width: 18, height: 18, flexShrink: 0 }} aria-hidden="true" />
          )}

          {/* Folder icon */}
          <Box
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              flexShrink: 0,
              color: isSelected ? 'var(--wb-accent)' : 'var(--wb-muted)',
            }}
            aria-hidden="true"
          >
            {isExpanded || isSelected ? <FolderOpen size={14} /> : <Folder size={14} />}
          </Box>

          {/* Folder label with full-path tooltip */}
          <Tooltip title={path} enterDelay={450} placement="right" arrow={false}>
            <Typography
              component="span"
              variant="body2"
              noWrap
              sx={{
                flex: 1,
                minWidth: 0,
                fontSize: compact ? 12.5 : 13,
                fontWeight: isSelected ? 600 : 400,
                lineHeight: 1.35,
              }}
            >
              {folder.name}
            </Typography>
          </Tooltip>

          {/* Optional recursive method count */}
          {count !== undefined && (
            <Typography
              component="span"
              variant="caption"
              className="tabular-nums"
              sx={{
                flexShrink: 0,
                ml: 0.5,
                color: isSelected ? 'var(--wb-accent)' : count === 0 ? 'var(--wb-muted)' : 'text.secondary',
                opacity: count === 0 && !isSelected ? 0.65 : 1,
                fontWeight: isSelected ? 600 : 400,
              }}
            >
              {count}
            </Typography>
          )}
        </Box>

        {hasChildren && isExpanded && (
          <Box role="group">{children.map((child) => renderNode(child))}</Box>
        )}
      </Box>
    );
  };

  return (
    <Box role="tree" aria-label="Method folders" sx={{ display: 'flex', flexDirection: 'column' }}>
      {nodes.map((node) => renderNode(node))}
    </Box>
  );
}

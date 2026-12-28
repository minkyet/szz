import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import clsx from "clsx";
import {
  Bold,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Strikethrough,
  Table2,
} from "lucide-react";
import { STUDIO_COPY } from "../../copy/studio";
import {
  STUDIO_IMAGE_ACCEPT,
  validateStudioImageFile,
} from "../../lib/studioSession";
import {
  createStudioMarkdownExtensions,
  sanitizePastedHtml,
} from "../../lib/studioMarkdown";
import { sanitizeExternalHttpsUrl } from "../../lib/urlPolicy";
import { Alert, Button, FormField, Input, Modal } from "../ui";

export interface StudioMarkdownEditorProps {
  value: string;
  onChange: (markdown: string) => void;
  allowedBlobUrls: ReadonlySet<string>;
  onInsertLocalImage: (file: File) => string | null;
  placeholder?: string;
  disabled?: boolean;
}

function filenameToAlt(filename: string): string {
  const trimmed = filename.trim();
  if (!trimmed) return "이미지";
  const withoutExt = trimmed.replace(/\.[^/.]+$/, "").trim();
  return withoutExt || "이미지";
}

const EMPTY_TOOLBAR_STATE = {
  h1: false,
  h2: false,
  h3: false,
  bold: false,
  italic: false,
  strike: false,
  bulletList: false,
  orderedList: false,
  taskList: false,
  blockquote: false,
  codeBlock: false,
  table: false,
  link: false,
};

interface ToolbarButtonProps {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

const ToolbarButton: React.FC<ToolbarButtonProps> = ({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}) => (
  <Button
    variant={active ? "secondary" : "ghost"}
    size="icon"
    disabled={disabled}
    aria-label={label}
    aria-pressed={active}
    title={label}
    onClick={onClick}
    className={clsx(active && "text-szz-matcha")}
  >
    {children}
  </Button>
);

export const StudioMarkdownEditor: React.FC<StudioMarkdownEditorProps> = ({
  value,
  onChange,
  allowedBlobUrls,
  onInsertLocalImage,
  placeholder = STUDIO_COPY.editor.placeholder,
  disabled = false,
}) => {
  const allowedBlobUrlsRef = useRef<ReadonlySet<string>>(allowedBlobUrls);
  allowedBlobUrlsRef.current = allowedBlobUrls;
  const pendingBlobUrlsRef = useRef<Set<string>>(new Set());

  const getEffectiveAllowedBlobUrls = useCallback((): ReadonlySet<string> => {
    if (pendingBlobUrlsRef.current.size === 0) {
      return allowedBlobUrlsRef.current;
    }
    return new Set([...allowedBlobUrlsRef.current, ...pendingBlobUrlsRef.current]);
  }, []);

  useEffect(() => {
    for (const url of pendingBlobUrlsRef.current) {
      if (allowedBlobUrls.has(url)) {
        pendingBlobUrlsRef.current.delete(url);
      }
    }
  }, [allowedBlobUrls]);

  useEffect(() => {
    return () => {
      pendingBlobUrlsRef.current.clear();
    };
  }, []);

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const onInsertLocalImageRef = useRef(onInsertLocalImage);
  onInsertLocalImageRef.current = onInsertLocalImage;

  const lastEmittedMarkdownRef = useRef("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const focusRafRef = useRef<number | null>(null);

  const [editorNotice, setEditorNotice] = useState<{
    variant: "warning" | "danger";
    message: string;
  } | null>(null);

  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [linkText, setLinkText] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [hasSelectionWhenLinkOpened, setHasSelectionWhenLinkOpened] = useState(false);
  const [isEditingExistingLink, setIsEditingExistingLink] = useState(false);

  const extensions = useMemo(
    () =>
      createStudioMarkdownExtensions({
        getAllowedBlobUrls: getEffectiveAllowedBlobUrls,
        placeholder,
        onBlockedImage: () => {
          setEditorNotice({
            variant: "warning",
            message: STUDIO_COPY.editor.blockedImageNotice,
          });
        },
      }),
    [getEffectiveAllowedBlobUrls, placeholder]
  );

  const insertImageFile = useCallback(
    (file: File, targetEditor: Editor | null) => {
      if (!targetEditor) return;
      const check = validateStudioImageFile(file);
      if (!check.ok) {
        setEditorNotice({
          variant: "danger",
          message:
            check.reason === "size"
              ? STUDIO_COPY.media.invalidSize
              : STUDIO_COPY.media.invalidMime,
        });
        return;
      }

      const blobUrl = onInsertLocalImageRef.current(file);
      if (!blobUrl) {
        setEditorNotice({
          variant: "danger",
          message: STUDIO_COPY.editor.invalidFileNotice,
        });
        return;
      }

      // Register synchronously so Tiptap's immediate renderHTML/onUpdate accepts the new blob URL before React commits.
      pendingBlobUrlsRef.current.add(blobUrl);
      setEditorNotice(null);
      targetEditor
        .chain()
        .focus()
        .setImage({
          src: blobUrl,
          alt: filenameToAlt(file.name),
        })
        .run();
    },
    []
  );

  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    content: "",
    contentType: "markdown",
    extensions,
    editorProps: {
      attributes: {
        class: "szz-wysiwyg min-h-[280px] px-4 py-3.5 focus:outline-none select-text cursor-text",
        "aria-label": STUDIO_COPY.editor.ariaLabel,
      },
      transformPastedHTML(html) {
        const sanitized = sanitizePastedHtml(html, getEffectiveAllowedBlobUrls());
        if (sanitized.blockedImages) {
          setEditorNotice({
            variant: "warning",
            message: STUDIO_COPY.editor.blockedImageNotice,
          });
        }
        return sanitized.html;
      },
      handleDrop(view, event) {
        const files = event.dataTransfer?.files;
        if (!files || files.length === 0) {
          return false;
        }
        const fileList = Array.from(files);
        event.preventDefault();
        const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
        if (coords && editorRef.current) {
          editorRef.current.commands.setTextSelection(coords.pos);
        }
        for (const file of fileList) {
          insertImageFile(file, editorRef.current);
        }
        return true;
      },
      handlePaste(_view, event) {
        const files = event.clipboardData?.files;
        if (!files || files.length === 0) {
          return false;
        }
        const fileList = Array.from(files);
        event.preventDefault();
        for (const file of fileList) {
          insertImageFile(file, editorRef.current);
        }
        return true;
      },
    },
    onUpdate({ editor: updated }) {
      const nextMd = updated.getMarkdown();
      lastEmittedMarkdownRef.current = nextMd;
      onChangeRef.current(nextMd);
    },
  });

  const editorRef = useRef(editor);
  editorRef.current = editor;

  const toolbarState =
    useEditorState({
      editor,
      selector: (ctx) => {
        const current = ctx.editor;
        return {
          h1: Boolean(current?.isActive("heading", { level: 1 })),
          h2: Boolean(current?.isActive("heading", { level: 2 })),
          h3: Boolean(current?.isActive("heading", { level: 3 })),
          bold: Boolean(current?.isActive("bold")),
          italic: Boolean(current?.isActive("italic")),
          strike: Boolean(current?.isActive("strike")),
          bulletList: Boolean(current?.isActive("bulletList")),
          orderedList: Boolean(current?.isActive("orderedList")),
          taskList: Boolean(current?.isActive("taskList")),
          blockquote: Boolean(current?.isActive("blockquote")),
          codeBlock: Boolean(current?.isActive("codeBlock")),
          table: Boolean(current?.isActive("table")),
          link: Boolean(current?.isActive("link")),
        };
      },
    }) ?? EMPTY_TOOLBAR_STATE;

  useEffect(() => {
    if (!editor) return;
    if (editor.isEditable !== !disabled) {
      editor.setEditable(!disabled, false);
    }
  }, [editor, disabled]);

  // Sync external value changes (e.g., revert draft) without disrupting cursor during typing.
  useEffect(() => {
    if (!editor) return;
    if (value === lastEmittedMarkdownRef.current) return;
    lastEmittedMarkdownRef.current = value;
    editor.commands.setContent(value, { contentType: "markdown", emitUpdate: false });
  }, [editor, value]);

  useEffect(() => {
    return () => {
      if (focusRafRef.current !== null && typeof window !== "undefined") {
        window.cancelAnimationFrame(focusRafRef.current);
        focusRafRef.current = null;
      }
    };
  }, []);

  const focusEditorAfterModal = () => {
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      if (focusRafRef.current !== null) {
        window.cancelAnimationFrame(focusRafRef.current);
      }
      focusRafRef.current = window.requestAnimationFrame(() => {
        focusRafRef.current = null;
        editorRef.current?.commands.focus();
      });
    } else {
      editorRef.current?.commands.focus();
    }
  };

  const openLinkModal = () => {
    if (!editor) return;
    const { from, to, empty } = editor.state.selection;
    const existingHref = editor.getAttributes("link").href;
    const hasLink = Boolean(existingHref);
    setHasSelectionWhenLinkOpened(!empty);
    setIsEditingExistingLink(hasLink);
    setLinkText(empty ? "" : editor.state.doc.textBetween(from, to, " "));
    setLinkUrl(typeof existingHref === "string" ? existingHref : "");
    setLinkError(null);
    setIsLinkModalOpen(true);
  };

  const closeLinkModal = () => {
    setIsLinkModalOpen(false);
    setLinkError(null);
  };

  const handleSaveLink = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editor) return;

    const safeHref = sanitizeExternalHttpsUrl(linkUrl);
    if (!safeHref) {
      setLinkError(STUDIO_COPY.editor.linkModal.invalidUrl);
      return;
    }

    if (!hasSelectionWhenLinkOpened && !isEditingExistingLink) {
      const label = linkText.trim() || safeHref;
      editor
        .chain()
        .focus()
        .insertContent({
          type: "text",
          text: label,
          marks: [{ type: "link", attrs: { href: safeHref } }],
        })
        .run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href: safeHref }).run();
    }

    setIsLinkModalOpen(false);
    setLinkError(null);
    focusEditorAfterModal();
  };

  const handleRemoveLink = () => {
    if (!editor) return;
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    setIsLinkModalOpen(false);
    setLinkError(null);
    focusEditorAfterModal();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !editor) return;
    insertImageFile(file, editor);
  };

  const controlsDisabled = !editor || disabled;
  const isInTable = toolbarState.table;

  return (
    <div className="flex flex-col gap-2">
      <div className="rounded-2xl border border-szz-border bg-szz-surface-0 overflow-hidden">
        <div
          role="toolbar"
          aria-label={STUDIO_COPY.editor.toolbarAriaLabel}
          className="flex flex-wrap items-center gap-1 px-2.5 py-2 border-b border-szz-border bg-szz-surface-1"
        >
          <ToolbarButton
            label={STUDIO_COPY.editor.tools.heading1}
            active={toolbarState.h1}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
          >
            <Heading1 className="w-4 h-4" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label={STUDIO_COPY.editor.tools.heading2}
            active={toolbarState.h2}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
          >
            <Heading2 className="w-4 h-4" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label={STUDIO_COPY.editor.tools.heading3}
            active={toolbarState.h3}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
          >
            <Heading3 className="w-4 h-4" aria-hidden="true" />
          </ToolbarButton>

          <span className="w-px h-5 bg-szz-border mx-1" aria-hidden="true" />

          <ToolbarButton
            label={STUDIO_COPY.editor.tools.bold}
            active={toolbarState.bold}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleBold().run()}
          >
            <Bold className="w-4 h-4" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label={STUDIO_COPY.editor.tools.italic}
            active={toolbarState.italic}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleItalic().run()}
          >
            <Italic className="w-4 h-4" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label={STUDIO_COPY.editor.tools.strike}
            active={toolbarState.strike}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleStrike().run()}
          >
            <Strikethrough className="w-4 h-4" aria-hidden="true" />
          </ToolbarButton>

          <span className="w-px h-5 bg-szz-border mx-1" aria-hidden="true" />

          <ToolbarButton
            label={STUDIO_COPY.editor.tools.bulletList}
            active={toolbarState.bulletList}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
          >
            <List className="w-4 h-4" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label={STUDIO_COPY.editor.tools.orderedList}
            active={toolbarState.orderedList}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          >
            <ListOrdered className="w-4 h-4" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label={STUDIO_COPY.editor.tools.taskList}
            active={toolbarState.taskList}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleTaskList().run()}
          >
            <ListChecks className="w-4 h-4" aria-hidden="true" />
          </ToolbarButton>

          <span className="w-px h-5 bg-szz-border mx-1" aria-hidden="true" />

          <ToolbarButton
            label={STUDIO_COPY.editor.tools.blockquote}
            active={toolbarState.blockquote}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleBlockquote().run()}
          >
            <Quote className="w-4 h-4" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label={STUDIO_COPY.editor.tools.codeBlock}
            active={toolbarState.codeBlock}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
          >
            <Code2 className="w-4 h-4" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label={STUDIO_COPY.editor.tools.table}
            active={isInTable}
            disabled={controlsDisabled}
            onClick={() =>
              editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
            }
          >
            <Table2 className="w-4 h-4" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label={STUDIO_COPY.editor.tools.horizontalRule}
            disabled={controlsDisabled}
            onClick={() => editor?.chain().focus().setHorizontalRule().run()}
          >
            <Minus className="w-4 h-4" aria-hidden="true" />
          </ToolbarButton>

          <span className="w-px h-5 bg-szz-border mx-1" aria-hidden="true" />

          <ToolbarButton
            label={STUDIO_COPY.editor.tools.link}
            active={toolbarState.link}
            disabled={controlsDisabled}
            onClick={openLinkModal}
          >
            <Link2 className="w-4 h-4" aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton
            label={STUDIO_COPY.editor.tools.image}
            disabled={controlsDisabled}
            onClick={() => fileInputRef.current?.click()}
          >
            <ImagePlus className="w-4 h-4" aria-hidden="true" />
          </ToolbarButton>

          <input
            ref={fileInputRef}
            type="file"
            accept={STUDIO_IMAGE_ACCEPT}
            onChange={handleFileChange}
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
          />
        </div>

        {isInTable && editor && (
          <div
            role="toolbar"
            aria-label={STUDIO_COPY.editor.tableToolbarAriaLabel}
            className="flex flex-wrap items-center gap-1.5 px-3 py-1.5 border-b border-szz-border bg-szz-mantle"
          >
            <Button
              variant="ghost"
              size="sm"
              onClick={() => editor.chain().focus().addRowAfter().run()}
            >
              {STUDIO_COPY.editor.tableActions.addRowAfter}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => editor.chain().focus().deleteRow().run()}
            >
              {STUDIO_COPY.editor.tableActions.deleteRow}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => editor.chain().focus().addColumnAfter().run()}
            >
              {STUDIO_COPY.editor.tableActions.addColumnAfter}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => editor.chain().focus().deleteColumn().run()}
            >
              {STUDIO_COPY.editor.tableActions.deleteColumn}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => editor.chain().focus().deleteTable().run()}
              className="text-szz-berry hover:text-szz-berry"
            >
              {STUDIO_COPY.editor.tableActions.deleteTable}
            </Button>
          </div>
        )}

        {editor ? (
          <EditorContent editor={editor} />
        ) : (
          <div
            className="min-h-[280px] px-4 py-3.5 bg-szz-surface-0 select-text"
            aria-busy="true"
          >
            <div className="space-y-3 animate-pulse">
              <div className="h-7 w-1/3 rounded-lg bg-szz-surface-1" />
              <div className="h-4 w-5/6 rounded-lg bg-szz-surface-1" />
              <div className="h-4 w-2/3 rounded-lg bg-szz-surface-1" />
            </div>
          </div>
        )}
      </div>

      {editorNotice && (
        <Alert variant={editorNotice.variant}>{editorNotice.message}</Alert>
      )}

      <Modal
        isOpen={isLinkModalOpen}
        onClose={closeLinkModal}
        title={STUDIO_COPY.editor.linkModal.title}
        size="sm"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            <div>
              {isEditingExistingLink && (
                <Button variant="ghost" size="sm" onClick={handleRemoveLink} className="text-szz-berry">
                  {STUDIO_COPY.editor.linkModal.remove}
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={closeLinkModal}>
                {STUDIO_COPY.editor.linkModal.cancel}
              </Button>
              <Button variant="primary" size="sm" type="submit" form="studio-link-form">
                {STUDIO_COPY.editor.linkModal.save}
              </Button>
            </div>
          </div>
        }
      >
        <form id="studio-link-form" noValidate onSubmit={handleSaveLink} className="space-y-4">
          {!hasSelectionWhenLinkOpened && !isEditingExistingLink && (
            <FormField label={STUDIO_COPY.editor.linkModal.textLabel} htmlFor="studio-link-text">
              <Input
                id="studio-link-text"
                value={linkText}
                onChange={(e) => setLinkText(e.target.value)}
                placeholder={STUDIO_COPY.editor.linkModal.textPlaceholder}
                className="select-text cursor-text"
              />
            </FormField>
          )}
          <FormField
            label={STUDIO_COPY.editor.linkModal.urlLabel}
            htmlFor="studio-link-url"
            error={linkError ?? undefined}
          >
            <Input
              id="studio-link-url"
              type="url"
              value={linkUrl}
              onChange={(e) => {
                setLinkUrl(e.target.value);
                if (linkError) setLinkError(null);
              }}
              placeholder={STUDIO_COPY.editor.linkModal.urlPlaceholder}
              className="select-text cursor-text"
            />
          </FormField>
        </form>
      </Modal>
    </div>
  );
};

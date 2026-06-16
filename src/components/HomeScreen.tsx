"use client";

import styled from "@emotion/styled";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Edit3,
  HardDrive,
  LogIn,
  LogOut,
  Settings,
  StickyNote,
  Trash2,
  Upload,
  X
} from "lucide-react";
import { signOut, useSession } from "next-auth/react";
import { useEffect, useRef, useState } from "react";

import { getCopy } from "@/lib/client/i18n";
import { getCurrentLocalUser, loginOrCreateLocalUser, logoutLocalUser, type LocalUser } from "@/lib/client/local-auth";
import type { BookmarkRecord } from "@/lib/client/local-bookmarks";
import type { RecentDocumentCard } from "@/lib/client/recent";
import type { LanguageMode } from "@/lib/client/settings";

type HomeScreenProps = {
  recentDocuments: RecentDocumentCard[];
  bookmarks: BookmarkRecord[];
  language: LanguageMode;
  notice?: string;
  onFile: (file: File) => void;
  onPasteMarkdown: (markdown: string) => void;
  onOpenRecent: (document: RecentDocumentCard) => void;
  onOpenBookmark: (bookmark: BookmarkRecord) => void;
  onOpenNotes: () => void;
  onOpenSettings: () => void;
  onEditDocument: (document: RecentDocumentCard) => void;
  onDeleteDocument: (document: RecentDocumentCard) => void;
};

export function HomeScreen({
  recentDocuments,
  bookmarks,
  language,
  notice,
  onFile,
  onPasteMarkdown,
  onOpenRecent,
  onOpenBookmark,
  onOpenNotes,
  onOpenSettings,
  onEditDocument,
  onDeleteDocument
}: HomeScreenProps) {
  const text = getCopy(language);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setDragging] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginId, setLoginId] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState<string>();
  const [localUser, setLocalUser] = useState<LocalUser | null>(null);
  const [pastedMarkdown, setPastedMarkdown] = useState("");
  const { data: session, status } = useSession();
  const pasteText = getPasteCopy(language);

  useEffect(() => {
    setLocalUser(getCurrentLocalUser());
  }, []);

  const handleLocalLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoginError(undefined);

    try {
      const user = await loginOrCreateLocalUser(loginId, loginPassword);
      setLocalUser(user);
      setLoginOpen(false);
      setLoginId("");
      setLoginPassword("");
    } catch (error) {
      setLoginError(resolveLoginError(error, text));
    }
  };

  const handleLocalLogout = () => {
    logoutLocalUser();
    setLocalUser(null);
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) {
      onFile(file);
    }
  };
  const groupedDocuments = groupRecentDocuments(recentDocuments);

  return (
    <Shell>
      <Header>
        <Brand>
          <LogoMark>
            <BookOpen size={21} />
          </LogoMark>
          <div>
            <strong>MarkPage</strong>
            <span>{text.appSubtitle}</span>
          </div>
        </Brand>
        <HeaderActions>
          <IconButton type="button" onClick={onOpenNotes} aria-label={text.openNotes} title={text.notes}>
            <StickyNote size={18} strokeWidth={2.2} />
          </IconButton>
          <IconButton type="button" onClick={onOpenSettings} aria-label={text.openSettings} title={text.settings}>
            <Settings size={18} strokeWidth={2.2} />
          </IconButton>
          {status === "authenticated" ? (
            <AuthButton type="button" onClick={() => signOut()}>
              <LogOut size={16} />
              <span>{session.user?.email ?? text.logout}</span>
            </AuthButton>
          ) : localUser ? (
            <AuthButton type="button" onClick={handleLocalLogout}>
              <LogOut size={16} />
              <span>{localUser.username}</span>
            </AuthButton>
          ) : (
            <AuthButton type="button" onClick={() => setLoginOpen(true)}>
              <LogIn size={16} />
              <span>{text.login}</span>
            </AuthButton>
          )}
        </HeaderActions>
      </Header>

      <MainGrid>
        <RecentPanel>
          {bookmarks.length > 0 ? (
            <BookmarkHomeSection>
              <SectionTitle>{text.bookmarks}</SectionTitle>
              <BookmarkCards>
                {bookmarks.slice(0, 6).map((bookmark) => (
                  <BookmarkCard key={bookmark.id} type="button" onClick={() => onOpenBookmark(bookmark)}>
                    <strong>{bookmark.docTitle}</strong>
                    <span>
                      {text.page} {bookmark.page} · {bookmark.pageTitle}
                    </span>
                  </BookmarkCard>
                ))}
              </BookmarkCards>
            </BookmarkHomeSection>
          ) : null}

          <SectionTitle>{text.recentDocuments}</SectionTitle>
          {recentDocuments.length === 0 ? (
            <EmptyState>{text.noRecentDocuments}</EmptyState>
          ) : (
            <GroupList>
              {groupedDocuments.map(({ groupName, documents }) => {
                const displayGroupName = groupName === "Default" ? text.defaultGroup : groupName;
                const collapsed = Boolean(collapsedGroups[groupName]);

                return (
                  <GroupSection key={groupName}>
                    <GroupHeader
                      type="button"
                      onClick={() => setCollapsedGroups((current) => ({ ...current, [groupName]: !collapsed }))}
                    >
                      {collapsed ? <ChevronRight size={17} /> : <ChevronDown size={17} />}
                      <span>{displayGroupName}</span>
                      <small>{documents.length}</small>
                    </GroupHeader>

                    {!collapsed ? (
                      <Cards>
                        {documents.map((document) => (
                          <RecentCard
                            key={`${document.id ?? "local"}-${document.hash}`}
                            role="button"
                            tabIndex={0}
                            onClick={() => onOpenRecent(document)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                onOpenRecent(document);
                              }
                            }}
                          >
                            <CardContent>
                              <strong>{document.displayTitle || document.title}</strong>
                              <span>
                                {text.page} {document.lastPage}
                                {document.totalPages ? ` / ${document.totalPages}` : ""}
                              </span>
                              <small>{document.hasLocalSource ? text.readyOnDevice : text.needsReupload}</small>
                            </CardContent>
                            <CardActions>
                              <CardIconButton
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  onEditDocument(document);
                                }}
                                aria-label={text.openDocumentEditor}
                                title={text.edit}
                              >
                                <Edit3 size={16} />
                              </CardIconButton>
                              <CardIconButton
                                type="button"
                                data-danger="true"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  onDeleteDocument(document);
                                }}
                                aria-label={text.deleteDocument}
                                title={text.deleteDocument}
                              >
                                <Trash2 size={16} />
                              </CardIconButton>
                            </CardActions>
                          </RecentCard>
                        ))}
                      </Cards>
                    ) : null}
                  </GroupSection>
                );
              })}
            </GroupList>
          )}
        </RecentPanel>

        <InputColumn>
          <DropZone
            isDragging={isDragging}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".md,.markdown,text/markdown,text/plain"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  onFile(file);
                }
                event.currentTarget.value = "";
              }}
            />
            <UploadIcon>
              <Upload size={28} strokeWidth={2.1} />
            </UploadIcon>
            <strong>{text.dropMarkdown}</strong>
            <span>{text.fileRequirements}</span>
            <PrimaryButton type="button" onClick={() => inputRef.current?.click()}>
              {text.selectFile}
            </PrimaryButton>
            {notice ? <Notice>{notice}</Notice> : null}
          </DropZone>

          <PastePanel>
            <PasteHeader>
              <strong>{pasteText.title}</strong>
              <span>{pasteText.hint}</span>
            </PasteHeader>
            <PasteTextarea
              value={pastedMarkdown}
              placeholder={pasteText.placeholder}
              onChange={(event) => setPastedMarkdown(event.target.value)}
            />
            <PasteActions>
              <button type="button" onClick={() => setPastedMarkdown("")} disabled={!pastedMarkdown.trim()}>
                {text.cancel}
              </button>
              <PrimaryButton
                type="button"
                onClick={() => {
                  onPasteMarkdown(pastedMarkdown);
                  setPastedMarkdown("");
                }}
                disabled={!pastedMarkdown.trim()}
              >
                {pasteText.open}
              </PrimaryButton>
            </PasteActions>
          </PastePanel>
        </InputColumn>
      </MainGrid>

      <ModeHint>
        <HardDrive size={16} />
        <span>{text.localModeHint}</span>
      </ModeHint>

      {loginOpen ? (
        <DialogOverlay onMouseDown={() => setLoginOpen(false)}>
          <LoginDialog onMouseDown={(event) => event.stopPropagation()} onSubmit={handleLocalLogin}>
            <DialogHeader>
              <div>
                <strong>{text.login}</strong>
                <span>{text.loginDescription}</span>
              </div>
              <button type="button" onClick={() => setLoginOpen(false)} aria-label={text.closeLogin}>
                <X size={18} />
              </button>
            </DialogHeader>
            <LoginFields>
              <label>
                <span>{text.id}</span>
                <input value={loginId} onChange={(event) => setLoginId(event.target.value)} autoFocus />
              </label>
              <label>
                <span>{text.password}</span>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(event) => setLoginPassword(event.target.value)}
                />
              </label>
            </LoginFields>
            {loginError ? <LoginError>{loginError}</LoginError> : null}
            <LoginSubmit type="submit">{text.loginCreate}</LoginSubmit>
          </LoginDialog>
        </DialogOverlay>
      ) : null}

    </Shell>
  );
}

function groupRecentDocuments(documents: RecentDocumentCard[]) {
  const groups = new Map<string, RecentDocumentCard[]>();

  documents.forEach((document) => {
    const groupName = document.groupName?.trim() || "Default";
    groups.set(groupName, [...(groups.get(groupName) ?? []), document]);
  });

  return Array.from(groups.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([groupName, groupDocuments]) => ({
      groupName,
      documents: groupDocuments
    }));
}

function resolveLoginError(error: unknown, text: ReturnType<typeof getCopy>) {
  const message = error instanceof Error ? error.message : "";

  if (message === "idTooShort") {
    return text.idTooShort;
  }

  if (message === "passwordTooShort") {
    return text.passwordTooShort;
  }

  if (message === "passwordMismatch") {
    return text.passwordMismatch;
  }

  return text.loginFailed;
}

function getPasteCopy(language: LanguageMode) {
  if (language === "en") {
    return {
      title: "Paste Markdown",
      hint: "Paste raw Markdown text and open it like a document.",
      placeholder: "# Title\n\nPaste Markdown here...",
      open: "Open pasted text"
    };
  }

  return {
    title: "\ub9c8\ud06c\ub2e4\uc6b4 \ubd99\uc5ec\ub123\uae30",
    hint: "\ub9c8\ud06c\ub2e4\uc6b4 \uc6d0\ubb38\uc744 \ubd99\uc5ec\ub123\uc5b4 \ubb38\uc11c\ucc98\ub7fc \uc5f4 \uc218 \uc788\uc5b4\uc694.",
    placeholder: "# \uc81c\ubaa9\n\n\uc5ec\uae30\uc5d0 \ub9c8\ud06c\ub2e4\uc6b4\uc744 \ubd99\uc5ec\ub123\uc73c\uc138\uc694...",
    open: "\ubd99\uc5ec\ub123\uc740 \uae00 \uc5f4\uae30"
  };
}

const Shell = styled.div`
  position: relative;
  min-height: 100vh;
  background: var(--app-bg);
  color: var(--text);
`;

const Header = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1rem clamp(1rem, 4vw, 2.5rem);
  border-bottom: 1px solid var(--line);

  @media (max-width: 760px) {
    gap: 0.6rem;
    padding: 0.75rem;
  }
`;

const Brand = styled.div`
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;

  span {
    display: block;
    color: var(--muted);
    font-size: 0.85rem;
  }

  strong,
  span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

const LogoMark = styled.div`
  display: grid;
  width: 42px;
  height: 42px;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: linear-gradient(145deg, var(--accent), #4b5563);
  color: white;
  font-weight: 800;
  box-shadow: 0 10px 24px rgba(75, 85, 99, 0.22);
`;

const HeaderActions = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
`;

const IconButton = styled.button`
  display: inline-grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel);
  color: var(--text);
  cursor: pointer;
`;

const AuthButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  min-height: 38px;
  max-width: 220px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel);
  color: var(--text);
  padding: 0 0.9rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;

  span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (max-width: 760px) {
    max-width: 128px;
    padding: 0 0.7rem;
  }
`;

const MainGrid = styled.main`
  display: grid;
  grid-template-columns: minmax(280px, 420px) minmax(360px, 1fr);
  gap: clamp(1rem, 4vw, 2.5rem);
  padding: clamp(1rem, 4vw, 2.5rem);

  @media (max-width: 1040px) {
    grid-template-columns: 1fr;
    width: min(760px, 100%);
    margin: 0 auto;
    gap: 1rem;
    padding: 1.25rem;
  }

  @media (max-width: 820px) {
    grid-template-columns: 1fr;
    gap: 1rem;
    padding: 1rem;
  }

  @media (max-width: 760px) {
    padding: 0.75rem;
  }
`;

const ModeHint = styled.div`
  position: fixed;
  left: 1rem;
  bottom: 1rem;
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: color-mix(in srgb, var(--panel) 92%, transparent);
  color: var(--muted);
  padding: 0.45rem 0.7rem;
  font-size: 0.82rem;
  box-shadow: 0 10px 24px rgba(22, 33, 54, 0.08);
  backdrop-filter: blur(10px);

  @media (max-width: 760px) {
    position: static;
    margin: 0 0.75rem 0.75rem;
  }
`;

const RecentPanel = styled.section`
  min-width: 0;
`;

const InputColumn = styled.section`
  display: grid;
  align-content: start;
  gap: 1rem;
  min-width: 0;
`;

const BookmarkHomeSection = styled.section`
  margin-bottom: 1.25rem;
`;

const BookmarkCards = styled.div`
  display: grid;
  gap: 0.55rem;
`;

const BookmarkCard = styled.button`
  display: grid;
  gap: 0.25rem;
  width: 100%;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel);
  color: var(--text);
  padding: 0.75rem;
  text-align: left;
  cursor: pointer;

  strong,
  span {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  span {
    color: var(--muted);
    font-size: 0.82rem;
  }
`;

const SectionTitle = styled.h1`
  margin: 0 0 1rem;
  font-size: 1.1rem;
`;

const Cards = styled.div`
  display: grid;
  gap: 0.75rem;
`;

const GroupList = styled.div`
  display: grid;
  gap: 0.9rem;
`;

const GroupSection = styled.section`
  display: grid;
  gap: 0.55rem;
`;

const GroupHeader = styled.button`
  display: flex;
  align-items: center;
  gap: 0.45rem;
  width: 100%;
  min-height: 34px;
  border: 0;
  background: transparent;
  color: var(--muted);
  padding: 0;
  text-align: left;
  cursor: pointer;

  span {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
    font-weight: 800;
  }

  small {
    display: inline-grid;
    min-width: 26px;
    height: 22px;
    place-items: center;
    border: 1px solid var(--line);
    border-radius: 999px;
    color: var(--muted);
    font-size: 0.75rem;
  }
`;

const RecentCard = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  gap: 0.35rem;
  width: 100%;
  min-width: 0;
  min-height: 108px;
  text-align: left;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel);
  color: var(--text);
  padding: 1rem;
  cursor: pointer;

  strong {
    min-width: 0;
    white-space: normal;
    overflow-wrap: anywhere;
    word-break: break-word;
    line-height: 1.35;
  }

  span,
  small {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  @media (max-width: 760px) {
    min-height: 88px;
    padding: 0.8rem;
  }

  span,
  small {
    color: var(--muted);
  }
`;

const CardContent = styled.div`
  display: grid;
  min-width: 0;
  gap: 0.35rem;
`;

const CardActions = styled.div`
  display: grid;
  gap: 0.35rem;
`;

const CardIconButton = styled.button`
  display: inline-grid;
  width: 32px;
  height: 32px;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--app-bg);
  color: var(--muted);
  cursor: pointer;

  &:hover {
    color: var(--text);
  }

  &[data-danger="true"]:hover {
    border-color: color-mix(in srgb, var(--danger) 34%, var(--line));
    background: color-mix(in srgb, var(--danger) 10%, var(--app-bg));
    color: var(--danger);
  }
`;

const EmptyState = styled.div`
  border: 1px dashed var(--line);
  border-radius: 8px;
  color: var(--muted);
  padding: 1rem;
`;

const DropZone = styled.section<{ isDragging: boolean }>`
  display: grid;
  min-height: min(42vh, 420px);
  align-content: center;
  justify-items: center;
  gap: 0.75rem;
  border: 2px dashed ${({ isDragging }) => (isDragging ? "var(--accent)" : "var(--line)")};
  border-radius: 8px;
  background: ${({ isDragging }) => (isDragging ? "var(--accent-soft)" : "var(--panel)")};
  padding: clamp(2rem, 6vw, 4rem);
  text-align: center;
  box-shadow: 0 18px 46px rgba(22, 33, 54, 0.08);

  @media (max-width: 1040px) {
    min-height: 320px;
  }

  @media (max-width: 760px) {
    min-height: 300px;
    gap: 0.6rem;
    padding: 1.25rem;
  }
`;

const PastePanel = styled.section`
  display: grid;
  gap: 0.75rem;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel);
  padding: clamp(1rem, 3vw, 1.35rem);
  box-shadow: 0 14px 34px rgba(22, 33, 54, 0.06);
`;

const PasteHeader = styled.div`
  display: grid;
  gap: 0.28rem;

  strong {
    font-size: 0.98rem;
  }

  span {
    color: var(--muted);
    font-size: 0.84rem;
    line-height: 1.42;
  }
`;

const PasteTextarea = styled.textarea`
  min-height: 180px;
  max-height: 36vh;
  resize: vertical;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--app-bg);
  color: var(--text);
  padding: 0.85rem;
  line-height: 1.55;
  outline: none;
  font-family: "SFMono-Regular", Consolas, "Liberation Mono", monospace;
  font-size: 0.9rem;

  &:focus {
    border-color: color-mix(in srgb, var(--accent) 56%, var(--line));
  }
`;

const PasteActions = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;

  button:first-of-type {
    min-height: 38px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--app-bg);
    color: var(--muted);
    padding: 0 0.8rem;
    cursor: pointer;
    font-weight: 800;
  }

  button:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }
`;

const UploadIcon = styled.div`
  display: grid;
  width: 56px;
  height: 56px;
  place-items: center;
  border-radius: 8px;
  background: var(--accent-soft);
  color: var(--accent);

  @media (max-width: 760px) {
    width: 46px;
    height: 46px;
    font-size: 1.4rem;
  }
`;

const PrimaryButton = styled.button`
  margin-top: 0.5rem;
  min-height: 42px;
  border: 0;
  border-radius: 8px;
  background: var(--accent);
  color: white;
  padding: 0 1rem;
  font-weight: 700;
  cursor: pointer;
`;

const Notice = styled.p`
  max-width: 520px;
  color: var(--danger);
`;

const DialogOverlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  background: rgba(15, 23, 42, 0.32);
  padding: 1rem;
`;

const LoginDialog = styled.form`
  display: grid;
  gap: 1rem;
  width: min(390px, 100%);
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel);
  padding: 1rem;
  box-shadow: 0 24px 64px rgba(15, 23, 42, 0.22);
`;

const DialogHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;

  strong,
  span {
    display: block;
  }

  span {
    margin-top: 0.2rem;
    color: var(--muted);
    font-size: 0.86rem;
    line-height: 1.4;
  }

  button {
    display: inline-grid;
    flex: 0 0 auto;
    width: 34px;
    height: 34px;
    place-items: center;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--app-bg);
    color: var(--text);
    cursor: pointer;
  }
`;

const LoginFields = styled.div`
  display: grid;
  gap: 0.75rem;

  label {
    display: grid;
    gap: 0.35rem;
  }

  span {
    color: var(--muted);
    font-size: 0.84rem;
    font-weight: 700;
  }

  input {
    height: 42px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--app-bg);
    color: var(--text);
    padding: 0 0.75rem;
    outline: none;
  }

  input:focus {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--accent-soft);
  }
`;

const LoginError = styled.p`
  margin: 0;
  color: var(--danger);
  font-size: 0.9rem;
`;

const LoginSubmit = styled.button`
  height: 42px;
  border: 0;
  border-radius: 8px;
  background: var(--accent);
  color: white;
  font-weight: 800;
  cursor: pointer;
`;

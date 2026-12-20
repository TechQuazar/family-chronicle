// Bud detail page - shows messages to future and diary access

import { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { getAdapter } from '@/adapters';
import type { Bud, MessageToFuture, DiaryEntry } from '@/types/models';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  ArrowLeft,
  MessageCircle,
  BookHeart,
  Send,
  Leaf,
  Calendar,
  Pencil,
  Trash2,
  Lock,
  Globe,
  EyeOff,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';

const MOOD_OPTIONS = [
  'grateful',
  'joyful',
  'reflective',
  'nostalgic',
  'hopeful',
  'peaceful',
] as const;

function parseLocalDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function formatDateInput(date?: Date): string {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function BudDetail() {
  const { familyId, budId } = useParams<{ familyId: string; budId: string }>();
  const { user, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [bud, setBud] = useState<Bud | null>(null);
  const [messages, setMessages] = useState<MessageToFuture[]>([]);
  const [diaryEntries, setDiaryEntries] = useState<DiaryEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);

  // New message form state
  const [newMessage, setNewMessage] = useState('');
  const [newMessageIsPublic, setNewMessageIsPublic] = useState(true);
  const [newMessageUnlockAt, setNewMessageUnlockAt] = useState('');

  // New diary entry form state
  const [newDiaryEntry, setNewDiaryEntry] = useState('');
  const [newDiaryMood, setNewDiaryMood] = useState('none');

  // Edit-bud form state
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editBirthDate, setEditBirthDate] = useState('');
  const [editDeathDate, setEditDeathDate] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Delete-bud state
  const [deleteBudOpen, setDeleteBudOpen] = useState(false);
  const [isDeletingBud, setIsDeletingBud] = useState(false);

  // Edit/Delete message state
  const [editingMessage, setEditingMessage] = useState<MessageToFuture | null>(null);
  const [editMsgContent, setEditMsgContent] = useState('');
  const [editMsgIsPublic, setEditMsgIsPublic] = useState(true);
  const [editMsgUnlockAt, setEditMsgUnlockAt] = useState('');
  const [isSavingMessage, setIsSavingMessage] = useState(false);
  const [deletingMessage, setDeletingMessage] = useState<MessageToFuture | null>(null);
  const [isDeletingMessage, setIsDeletingMessage] = useState(false);

  // Edit/Delete diary entry state
  const [editingEntry, setEditingEntry] = useState<DiaryEntry | null>(null);
  const [editEntryContent, setEditEntryContent] = useState('');
  const [editEntryMood, setEditEntryMood] = useState('none');
  const [isSavingEntry, setIsSavingEntry] = useState(false);
  const [deletingEntry, setDeletingEntry] = useState<DiaryEntry | null>(null);
  const [isDeletingEntry, setIsDeletingEntry] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/auth');
    }
  }, [user, authLoading, navigate]);

  const loadBudData = useCallback(async () => {
    if (!budId) return;

    const adapter = getAdapter();

    const [budRes, messagesRes, diaryRes] = await Promise.all([
      adapter.buds.getBud(budId),
      adapter.messages.getMessagesByBud(budId),
      adapter.diary.getEntriesByBud(budId),
    ]);

    if (budRes.error) {
      toast({ title: 'Error loading bud', description: budRes.error.message, variant: 'destructive' });
      navigate(`/tree/${familyId}`);
      return;
    }

    setBud(budRes.data || null);
    setMessages(messagesRes.data || []);
    setDiaryEntries(diaryRes.data || []);
    setIsLoading(false);
  }, [budId, familyId, navigate, toast]);

  useEffect(() => {
    if (user && budId) {
      loadBudData();
    }
  }, [user, budId, loadBudData]);

  const isMessageLocked = (msg: MessageToFuture): boolean => {
    if (!msg.unlockAt) return false;
    const unlockTime = new Date(msg.unlockAt).getTime();
    return !isNaN(unlockTime) && unlockTime > Date.now();
  };

  const openEditDialog = () => {
    if (!bud) return;
    setEditName(bud.name);
    setEditBio(bud.bio || '');
    setEditBirthDate(formatDateInput(bud.birthDate));
    setEditDeathDate(formatDateInput(bud.deathDate));
    setEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!budId || !editName.trim()) return;

    if (editBirthDate && editDeathDate && editDeathDate < editBirthDate) {
      toast({ title: 'Invalid dates', description: 'Death date cannot be before birth date.', variant: 'destructive' });
      return;
    }

    setIsSavingEdit(true);
    const adapter = getAdapter();

    const { data, error } = await adapter.buds.updateBud(budId, {
      name: editName.trim(),
      bio: editBio.trim() || undefined,
      birthDate: editBirthDate ? parseLocalDate(editBirthDate) : undefined,
      deathDate: editDeathDate ? parseLocalDate(editDeathDate) : undefined,
    });

    if (error) {
      toast({ title: 'Failed to save changes', description: error.message, variant: 'destructive' });
    } else if (data) {
      setBud(data);
      setEditOpen(false);
      toast({ title: 'Bud updated', description: `${data.name}'s details have been saved.` });
    }
    setIsSavingEdit(false);
  };

  const handleDeleteBud = async () => {
    if (!budId) return;

    setIsDeletingBud(true);
    const adapter = getAdapter();
    const { error } = await adapter.buds.deleteBud(budId);

    if (error) {
      toast({ title: 'Failed to delete bud', description: error.message, variant: 'destructive' });
      setIsDeletingBud(false);
    } else {
      toast({ title: 'Bud deleted', description: `${bud?.name || 'Bud'} has been removed from the tree.` });
      navigate(`/tree/${familyId}`);
    }
  };

  const handleSendMessage = async () => {
    if (!user || !budId || !newMessage.trim()) return;

    setIsSending(true);
    const adapter = getAdapter();

    const { data, error } = await adapter.messages.createMessage({
      budId,
      authorId: user.id,
      content: newMessage.trim(),
      isPublic: newMessageIsPublic,
      unlockAt: newMessageUnlockAt ? parseLocalDate(newMessageUnlockAt) : undefined,
    });

    if (error) {
      toast({ title: 'Failed to send message', description: error.message, variant: 'destructive' });
    } else if (data) {
      setMessages(prev => [data, ...prev]);
      setNewMessage('');
      setNewMessageIsPublic(true);
      setNewMessageUnlockAt('');
      toast({ title: 'Message sent', description: 'Your message to the future has been saved.' });
    }
    setIsSending(false);
  };

  const openEditMessage = (msg: MessageToFuture) => {
    setEditingMessage(msg);
    setEditMsgContent(msg.content);
    setEditMsgIsPublic(msg.isPublic);
    setEditMsgUnlockAt(formatDateInput(msg.unlockAt));
  };

  const handleSaveMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMessage || !editMsgContent.trim()) return;

    setIsSavingMessage(true);
    const adapter = getAdapter();
    const { data, error } = await adapter.messages.updateMessage(editingMessage.id, {
      content: editMsgContent.trim(),
      isPublic: editMsgIsPublic,
      unlockAt: editMsgUnlockAt ? parseLocalDate(editMsgUnlockAt) : undefined,
    });

    if (error) {
      toast({ title: 'Failed to update message', description: error.message, variant: 'destructive' });
    } else if (data) {
      setMessages(prev => prev.map(m => (m.id === data.id ? data : m)));
      setEditingMessage(null);
      toast({ title: 'Message updated', description: 'Your changes have been saved.' });
    }
    setIsSavingMessage(false);
  };

  const handleDeleteMessage = async () => {
    if (!deletingMessage) return;

    setIsDeletingMessage(true);
    const adapter = getAdapter();
    const { error } = await adapter.messages.deleteMessage(deletingMessage.id);

    if (error) {
      toast({ title: 'Failed to delete message', description: error.message, variant: 'destructive' });
    } else {
      setMessages(prev => prev.filter(m => m.id !== deletingMessage.id));
      toast({ title: 'Message deleted' });
      setDeletingMessage(null);
    }
    setIsDeletingMessage(false);
  };

  const handleSaveDiaryEntry = async () => {
    if (!user || !budId || !newDiaryEntry.trim()) return;

    setIsSending(true);
    const adapter = getAdapter();

    const { data, error } = await adapter.diary.createEntry({
      budId,
      content: newDiaryEntry.trim(),
      date: new Date(),
      mood: newDiaryMood !== 'none' ? newDiaryMood : undefined,
    });

    if (error) {
      toast({ title: 'Failed to save entry', description: error.message, variant: 'destructive' });
    } else if (data) {
      setDiaryEntries(prev => [data, ...prev]);
      setNewDiaryEntry('');
      setNewDiaryMood('none');
      toast({ title: 'Entry saved', description: 'Your diary entry has been recorded.' });
    }
    setIsSending(false);
  };

  const openEditEntry = (entry: DiaryEntry) => {
    setEditingEntry(entry);
    setEditEntryContent(entry.content);
    setEditEntryMood(entry.mood || 'none');
  };

  const handleSaveEditEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry || !editEntryContent.trim()) return;

    setIsSavingEntry(true);
    const adapter = getAdapter();
    const { data, error } = await adapter.diary.updateEntry(editingEntry.id, {
      content: editEntryContent.trim(),
      mood: editEntryMood !== 'none' ? editEntryMood : undefined,
    });

    if (error) {
      toast({ title: 'Failed to update entry', description: error.message, variant: 'destructive' });
    } else if (data) {
      setDiaryEntries(prev => prev.map(entry => (entry.id === data.id ? data : entry)));
      setEditingEntry(null);
      toast({ title: 'Entry updated', description: 'Your diary entry has been saved.' });
    }
    setIsSavingEntry(false);
  };

  const handleDeleteEntry = async () => {
    if (!deletingEntry) return;

    setIsDeletingEntry(true);
    const adapter = getAdapter();
    const { error } = await adapter.diary.deleteEntry(deletingEntry.id);

    if (error) {
      toast({ title: 'Failed to delete entry', description: error.message, variant: 'destructive' });
    } else {
      setDiaryEntries(prev => prev.filter(entry => entry.id !== deletingEntry.id));
      toast({ title: 'Entry deleted' });
      setDeletingEntry(null);
    }
    setIsDeletingEntry(false);
  };

  if (authLoading || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <Leaf className="w-12 h-12 text-primary animate-pulse-soft mx-auto mb-4" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  const initials = bud?.name
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || '?';

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border/50 bg-card/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="container mx-auto px-4 h-14 flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => navigate(`/tree/${familyId}`)}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Tree
          </Button>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 max-w-2xl">
        {/* Bud header */}
        <div className="flex items-center gap-4 mb-8">
          <div className="w-16 h-16 rounded-full bg-bud flex items-center justify-center text-xl font-medium text-primary-foreground shrink-0">
            {initials}
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="font-display text-2xl font-semibold truncate">{bud?.name}</h1>
            {(bud?.birthDate || bud?.deathDate) && (
              <p className="text-sm text-muted-foreground">
                {bud?.birthDate ? format(new Date(bud.birthDate), 'MMMM d, yyyy') : ''}
                {bud?.birthDate && bud?.deathDate ? ' — ' : ''}
                {bud?.deathDate ? format(new Date(bud.deathDate), 'MMMM d, yyyy') : ''}
              </p>
            )}
            {bud?.bio && (
              <p className="text-muted-foreground">{bud.bio}</p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Dialog open={editOpen} onOpenChange={setEditOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm" onClick={openEditDialog}>
                  <Pencil className="w-4 h-4 sm:mr-2" />
                  <span className="hidden sm:inline">Edit</span>
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle className="font-display text-xl">Edit Bud</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSaveEdit} className="space-y-4 mt-4">
                  <div className="space-y-2">
                    <Label htmlFor="editName">Name</Label>
                    <Input
                      id="editName"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="editBio">Bio</Label>
                    <Textarea
                      id="editBio"
                      placeholder="A short biography or description..."
                      value={editBio}
                      onChange={(e) => setEditBio(e.target.value)}
                      rows={3}
                      className="resize-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="editBirthDate">Birth date</Label>
                      <Input
                        id="editBirthDate"
                        type="date"
                        value={editBirthDate}
                        onChange={(e) => setEditBirthDate(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="editDeathDate">Death date</Label>
                      <Input
                        id="editDeathDate"
                        type="date"
                        value={editDeathDate}
                        onChange={(e) => setEditDeathDate(e.target.value)}
                      />
                    </div>
                  </div>
                  <Button type="submit" className="w-full" disabled={isSavingEdit}>
                    {isSavingEdit ? 'Saving...' : 'Save Changes'}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
            <Button
              variant="outline"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={() => setDeleteBudOpen(true)}
            >
              <Trash2 className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">Delete</span>
            </Button>
          </div>
        </div>

        <Tabs defaultValue="messages" className="w-full">
          <TabsList className="w-full mb-6">
            <TabsTrigger value="messages" className="flex-1">
              <MessageCircle className="w-4 h-4 mr-2" />
              Messages to Future
            </TabsTrigger>
            <TabsTrigger value="diary" className="flex-1">
              <BookHeart className="w-4 h-4 mr-2" />
              Diary
            </TabsTrigger>
          </TabsList>

          {/* Messages to Future Tab */}
          <TabsContent value="messages" className="space-y-6">
            {/* New message form */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="font-display text-lg">Write a message to the future</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Textarea
                  placeholder="Share a memory, wish, or message for future generations..."
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  rows={4}
                  className="resize-none"
                />
                <div className="flex flex-col sm:flex-row sm:items-end gap-4">
                  <div className="flex items-center gap-2 sm:pb-2">
                    <Switch
                      id="newMessagePublic"
                      checked={newMessageIsPublic}
                      onCheckedChange={setNewMessageIsPublic}
                    />
                    <Label htmlFor="newMessagePublic" className="cursor-pointer">
                      Visible to family
                    </Label>
                  </div>
                  <div className="space-y-1.5 flex-1">
                    <Label htmlFor="newMessageUnlockAt" className="text-xs text-muted-foreground">
                      Time-lock until (optional)
                    </Label>
                    <Input
                      id="newMessageUnlockAt"
                      type="date"
                      value={newMessageUnlockAt}
                      onChange={(e) => setNewMessageUnlockAt(e.target.value)}
                    />
                  </div>
                </div>
                <Button
                  onClick={handleSendMessage}
                  disabled={isSending || !newMessage.trim()}
                  className="w-full sm:w-auto"
                >
                  <Send className="w-4 h-4 mr-2" />
                  {isSending ? 'Sending...' : 'Send to Future'}
                </Button>
              </CardContent>
            </Card>

            {/* Messages list */}
            {messages.length > 0 ? (
              <div className="space-y-4">
                {messages.map(msg => {
                  const locked = isMessageLocked(msg);
                  const isAuthor = msg.authorId === user?.id;
                  const canManage = !locked || isAuthor;

                  return (
                    <Card key={msg.id}>
                      <CardContent className="pt-4">
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline" className="text-xs gap-1">
                              {msg.isPublic ? (
                                <>
                                  <Globe className="w-3 h-3" />
                                  Public
                                </>
                              ) : (
                                <>
                                  <EyeOff className="w-3 h-3" />
                                  Private
                                </>
                              )}
                            </Badge>
                            {locked && msg.unlockAt && (
                              <Badge variant="secondary" className="text-xs gap-1">
                                <Lock className="w-3 h-3" />
                                Locked until {format(new Date(msg.unlockAt), 'MMM d, yyyy')}
                              </Badge>
                            )}
                          </div>
                          {canManage && (
                            <div className="flex items-center gap-1 shrink-0">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                title="Edit message"
                                onClick={() => openEditMessage(msg)}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                title="Delete message"
                                onClick={() => setDeletingMessage(msg)}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          )}
                        </div>

                        {locked && msg.unlockAt ? (
                          <div className="flex items-center gap-2 rounded-md bg-muted/60 px-3 py-4 text-sm text-muted-foreground">
                            <Lock className="w-4 h-4 shrink-0" />
                            <span>
                              This message is sealed until {format(new Date(msg.unlockAt), 'MMMM d, yyyy')}.
                            </span>
                          </div>
                        ) : (
                          <p className="text-foreground whitespace-pre-wrap">{msg.content}</p>
                        )}

                        <p className="text-xs text-muted-foreground mt-3">
                          {format(new Date(msg.createdAt), 'MMMM d, yyyy')}
                        </p>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-12 text-muted-foreground">
                <MessageCircle className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p>No messages yet. Be the first to leave a message for the future.</p>
              </div>
            )}
          </TabsContent>

          {/* Diary Tab */}
          <TabsContent value="diary" className="space-y-6">
            {/* New diary entry form */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="font-display text-lg flex items-center gap-2">
                  <Calendar className="w-5 h-5" />
                  Today's Entry
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Textarea
                  placeholder="What's on your mind today? Record your thoughts, feelings, and experiences..."
                  value={newDiaryEntry}
                  onChange={(e) => setNewDiaryEntry(e.target.value)}
                  rows={6}
                  className="resize-none"
                />
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-1.5 sm:w-48">
                    <Label htmlFor="newDiaryMood" className="text-xs text-muted-foreground">
                      Mood (optional)
                    </Label>
                    <Select value={newDiaryMood} onValueChange={setNewDiaryMood}>
                      <SelectTrigger id="newDiaryMood">
                        <SelectValue placeholder="Select mood" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No mood</SelectItem>
                        {MOOD_OPTIONS.map((mood) => (
                          <SelectItem key={mood} value={mood} className="capitalize">
                            {mood}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    onClick={handleSaveDiaryEntry}
                    disabled={isSending || !newDiaryEntry.trim()}
                    className="w-full sm:w-auto"
                  >
                    <BookHeart className="w-4 h-4 mr-2" />
                    {isSending ? 'Saving...' : 'Save Entry'}
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Diary entries list */}
            {diaryEntries.length > 0 ? (
              <div className="space-y-4">
                {diaryEntries.map(entry => (
                  <Card key={entry.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <CardTitle className="font-display text-base">
                            {format(new Date(entry.date), 'EEEE, MMMM d, yyyy')}
                          </CardTitle>
                          {entry.mood && (
                            <Badge variant="secondary" className="capitalize text-xs">
                              {entry.mood}
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-foreground"
                            title="Edit entry"
                            onClick={() => openEditEntry(entry)}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            title="Delete entry"
                            onClick={() => setDeletingEntry(entry)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <p className="text-foreground whitespace-pre-wrap">{entry.content}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <div className="text-center py-12 text-muted-foreground">
                <BookHeart className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p>Your diary is empty. Start writing your first entry.</p>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>

      {/* Delete Bud Confirmation */}
      <AlertDialog open={deleteBudOpen} onOpenChange={setDeleteBudOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {bud?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete this bud along with
              its connections, messages to the future, and diary entries.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingBud}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDeleteBud();
              }}
              disabled={isDeletingBud}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeletingBud ? 'Deleting...' : 'Delete Bud'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit Message Dialog */}
      <Dialog open={!!editingMessage} onOpenChange={(open) => !open && setEditingMessage(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Edit Message</DialogTitle>
            <DialogDescription>
              Update your message, visibility, or optional time-lock date.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveMessage} className="space-y-4 mt-2">
            <div className="space-y-2">
              <Label htmlFor="editMsgContent">Message</Label>
              <Textarea
                id="editMsgContent"
                value={editMsgContent}
                onChange={(e) => setEditMsgContent(e.target.value)}
                rows={4}
                className="resize-none"
                required
              />
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="editMsgIsPublic"
                checked={editMsgIsPublic}
                onCheckedChange={setEditMsgIsPublic}
              />
              <Label htmlFor="editMsgIsPublic" className="cursor-pointer">
                Visible to family
              </Label>
            </div>
            <div className="space-y-2">
              <Label htmlFor="editMsgUnlockAt">Time-lock until (optional)</Label>
              <Input
                id="editMsgUnlockAt"
                type="date"
                value={editMsgUnlockAt}
                onChange={(e) => setEditMsgUnlockAt(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditingMessage(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSavingMessage || !editMsgContent.trim()}>
                {isSavingMessage ? 'Saving...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Message Confirmation */}
      <AlertDialog open={!!deletingMessage} onOpenChange={(open) => !open && setDeletingMessage(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this message?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. The message to the future will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingMessage}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDeleteMessage();
              }}
              disabled={isDeletingMessage}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeletingMessage ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit Diary Entry Dialog */}
      <Dialog open={!!editingEntry} onOpenChange={(open) => !open && setEditingEntry(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Edit Diary Entry</DialogTitle>
            <DialogDescription>
              Update your entry text or mood.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveEditEntry} className="space-y-4 mt-2">
            <div className="space-y-2">
              <Label htmlFor="editEntryContent">Entry</Label>
              <Textarea
                id="editEntryContent"
                value={editEntryContent}
                onChange={(e) => setEditEntryContent(e.target.value)}
                rows={5}
                className="resize-none"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="editEntryMood">Mood (optional)</Label>
              <Select value={editEntryMood} onValueChange={setEditEntryMood}>
                <SelectTrigger id="editEntryMood">
                  <SelectValue placeholder="Select mood" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No mood</SelectItem>
                  {MOOD_OPTIONS.map((mood) => (
                    <SelectItem key={mood} value={mood} className="capitalize">
                      {mood}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditingEntry(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSavingEntry || !editEntryContent.trim()}>
                {isSavingEntry ? 'Saving...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Diary Entry Confirmation */}
      <AlertDialog open={!!deletingEntry} onOpenChange={(open) => !open && setDeletingEntry(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this diary entry?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. The diary entry will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingEntry}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDeleteEntry();
              }}
              disabled={isDeletingEntry}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeletingEntry ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

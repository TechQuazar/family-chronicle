// Dashboard - Main authenticated page showing family trees

import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { getAdapter } from '@/adapters';
import type { Family, FamilyInvite, FamilyMember, FamilyRole } from '@/types/models';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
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
  Leaf,
  Plus,
  TreeDeciduous,
  LogOut,
  Download,
  Upload,
  Pencil,
  Users,
  Trash2,
  UserPlus,
  Copy,
  Check,
  Mail,
} from 'lucide-react';
import { backupCounts, downloadBackup, importBackup, parseBackup } from '@/lib/backup';
import { useToast } from '@/hooks/use-toast';

export default function Dashboard() {
  const { user, signOut, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [families, setFamilies] = useState<Family[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [newFamilyName, setNewFamilyName] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);

  // Join via invite state
  const [joinOpen, setJoinOpen] = useState(false);
  const [inviteToken, setInviteToken] = useState('');
  const [isJoining, setIsJoining] = useState(false);

  // Edit family state
  const [editingFamily, setEditingFamily] = useState<Family | null>(null);
  const [editFamilyName, setEditFamilyName] = useState('');
  const [editFamilyDescription, setEditFamilyDescription] = useState('');
  const [isSavingFamily, setIsSavingFamily] = useState(false);

  // Delete family state
  const [deletingFamily, setDeletingFamily] = useState<Family | null>(null);
  const [isDeletingFamily, setIsDeletingFamily] = useState(false);

  // Members & Invites state
  const [membersFamily, setMembersFamily] = useState<Family | null>(null);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [invites, setInvites] = useState<FamilyInvite[]>([]);
  const [isLoadingMembers, setIsLoadingMembers] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<FamilyRole, 'owner'>>('editor');
  const [isCreatingInvite, setIsCreatingInvite] = useState(false);
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);
  const [removingMemberId, setRemovingMemberId] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/auth');
    }
  }, [user, authLoading, navigate]);

  const loadFamilies = useCallback(async () => {
    if (!user) return;

    const adapter = getAdapter();
    const { data, error } = await adapter.families.getFamiliesByUser(user.id);

    if (error) {
      toast({ title: 'Error loading families', description: error.message, variant: 'destructive' });
    } else {
      setFamilies(data || []);
    }
    setIsLoading(false);
  }, [user, toast]);

  useEffect(() => {
    if (user) {
      loadFamilies();
    }
  }, [user, loadFamilies]);

  const handleCreateFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newFamilyName.trim()) return;

    setIsCreating(true);
    const adapter = getAdapter();

    const { data, error } = await adapter.families.createFamily({
      name: newFamilyName.trim(),
      createdById: user.id,
    });

    if (error) {
      toast({ title: 'Failed to create family', description: error.message, variant: 'destructive' });
    } else if (data) {
      setFamilies(prev => [...prev, data]);
      setNewFamilyName('');
      setDialogOpen(false);
      toast({ title: 'Family created!', description: `"${data.name}" is ready to grow.` });
    }
    setIsCreating(false);
  };

  const openEditFamily = (family: Family) => {
    setEditingFamily(family);
    setEditFamilyName(family.name);
    setEditFamilyDescription(family.description || '');
  };

  const handleSaveFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFamily || !editFamilyName.trim()) return;

    setIsSavingFamily(true);
    const adapter = getAdapter();
    const { data, error } = await adapter.families.updateFamily(editingFamily.id, {
      name: editFamilyName.trim(),
      description: editFamilyDescription.trim() || undefined,
    });

    if (error) {
      toast({ title: 'Failed to update family', description: error.message, variant: 'destructive' });
    } else if (data) {
      setFamilies(prev => prev.map(f => (f.id === data.id ? data : f)));
      setEditingFamily(null);
      toast({ title: 'Family updated', description: `"${data.name}" has been saved.` });
    }
    setIsSavingFamily(false);
  };

  const handleDeleteFamily = async () => {
    if (!deletingFamily) return;

    setIsDeletingFamily(true);
    const adapter = getAdapter();
    const { error } = await adapter.families.deleteFamily(deletingFamily.id);

    if (error) {
      toast({ title: 'Failed to delete family', description: error.message, variant: 'destructive' });
    } else {
      setFamilies(prev => prev.filter(f => f.id !== deletingFamily.id));
      toast({ title: 'Family deleted', description: `"${deletingFamily.name}" has been removed.` });
      setDeletingFamily(null);
    }
    setIsDeletingFamily(false);
  };

  const loadMembersAndInvites = useCallback(async (familyId: string) => {
    setIsLoadingMembers(true);
    const adapter = getAdapter();
    const [membersRes, invitesRes] = await Promise.all([
      adapter.members.getFamilyMembers(familyId),
      adapter.members.getFamilyInvites(familyId),
    ]);

    if (membersRes.error) {
      toast({ title: 'Error loading members', description: membersRes.error.message, variant: 'destructive' });
    } else {
      setMembers(membersRes.data || []);
    }

    if (invitesRes.error) {
      toast({ title: 'Error loading invites', description: invitesRes.error.message, variant: 'destructive' });
    } else {
      setInvites(invitesRes.data || []);
    }
    setIsLoadingMembers(false);
  }, [toast]);

  const openMembersDialog = (family: Family) => {
    setMembersFamily(family);
    setInviteEmail('');
    setInviteRole('editor');
    setCopiedInviteId(null);
    loadMembersAndInvites(family.id);
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !membersFamily || !inviteEmail.trim()) return;

    setIsCreatingInvite(true);
    const adapter = getAdapter();
    const { data, error } = await adapter.members.createInvite({
      familyId: membersFamily.id,
      email: inviteEmail.trim(),
      role: inviteRole,
      invitedBy: user.id,
    });

    if (error) {
      toast({ title: 'Failed to create invite', description: error.message, variant: 'destructive' });
    } else if (data) {
      setInvites(prev => [data, ...prev]);
      setInviteEmail('');
      toast({ title: 'Invite created', description: `Share the invite token with ${data.email}.` });
    }
    setIsCreatingInvite(false);
  };

  const handleCopyToken = async (invite: FamilyInvite) => {
    try {
      await navigator.clipboard.writeText(invite.token);
      setCopiedInviteId(invite.id);
      toast({ title: 'Token copied', description: 'Invite token copied to clipboard.' });
      setTimeout(() => {
        setCopiedInviteId(prev => (prev === invite.id ? null : prev));
      }, 2000);
    } catch {
      toast({ title: 'Copy failed', description: invite.token, variant: 'destructive' });
    }
  };

  const handleRemoveMember = async (member: FamilyMember) => {
    if (!membersFamily) return;

    setRemovingMemberId(member.id);
    const adapter = getAdapter();
    const { error } = await adapter.members.removeFamilyMember(membersFamily.id, member.userId);

    if (error) {
      toast({ title: 'Failed to remove member', description: error.message, variant: 'destructive' });
    } else {
      setMembers(prev => prev.filter(m => m.id !== member.id));
      toast({ title: 'Member removed', description: `${member.userName || member.userEmail || 'Member'} was removed.` });
    }
    setRemovingMemberId(null);
  };

  const handleJoinViaInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !inviteToken.trim()) return;

    setIsJoining(true);
    const adapter = getAdapter();
    const { error } = await adapter.members.acceptInvite(inviteToken.trim(), user.id);

    if (error) {
      toast({ title: 'Failed to join family', description: error.message, variant: 'destructive' });
    } else {
      await loadFamilies();
      setInviteToken('');
      setJoinOpen(false);
      toast({ title: 'Joined family!', description: 'The shared family tree is now in your dashboard.' });
    }
    setIsJoining(false);
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExport = () => {
    downloadBackup();
    toast({ title: 'Backup downloaded', description: 'Keep the file somewhere safe — it is the only copy of your chronicle outside this browser.' });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const backup = parseBackup(await file.text());
      const confirmed = window.confirm(
        `Restore this backup (${backupCounts(backup)})?\n\nThis replaces everything currently stored in this browser.`
      );
      if (!confirmed) return;
      importBackup(backup);
      await loadFamilies();
      toast({ title: 'Backup restored', description: backupCounts(backup) });
    } catch (err) {
      toast({
        title: 'Import failed',
        description: err instanceof Error ? err.message : 'Could not read that file.',
        variant: 'destructive',
      });
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/auth');
  };

  if (authLoading || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <Leaf className="w-12 h-12 text-primary animate-pulse-soft mx-auto mb-4" />
          <p className="text-muted-foreground">Loading your garden...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border/50 bg-card/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Leaf className="w-6 h-6 text-primary" />
            <span className="font-display text-xl font-semibold">Buds</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="text-sm text-muted-foreground hidden md:block mr-1">
              {user?.displayName}
            </span>
            <Dialog open={joinOpen} onOpenChange={setJoinOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm" title="Join a family tree with an invite token">
                  <UserPlus className="w-4 h-4 sm:mr-2" />
                  <span className="hidden sm:inline">Join via Invite</span>
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle className="font-display text-xl">Join a Family Tree</DialogTitle>
                  <DialogDescription>
                    Paste an invite token shared by a family member to join their tree.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleJoinViaInvite} className="space-y-4 mt-2">
                  <div className="space-y-2">
                    <Label htmlFor="inviteToken">Invite Token</Label>
                    <Input
                      id="inviteToken"
                      placeholder="Paste invite token..."
                      value={inviteToken}
                      onChange={(e) => setInviteToken(e.target.value)}
                      required
                    />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setJoinOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={isJoining || !inviteToken.trim()}>
                      {isJoining ? 'Joining...' : 'Join Tree'}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
            <Button variant="ghost" size="sm" onClick={handleExport} title="Download a JSON backup of all your trees">
              <Download className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">Backup</span>
            </Button>
            <Button variant="ghost" size="sm" onClick={() => fileInputRef.current?.click()} title="Restore from a JSON backup">
              <Upload className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">Restore</span>
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImportFile}
            />
            <Button variant="ghost" size="sm" onClick={handleSignOut}>
              <LogOut className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="font-display text-3xl font-semibold mb-2">Your Family Trees</h1>
          <p className="text-muted-foreground">
            Each tree holds the stories and memories of your loved ones.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {/* Create new family card */}
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Card className="border-dashed border-2 border-border hover:border-primary/50 cursor-pointer transition-colors group">
                <CardContent className="flex flex-col items-center justify-center h-48">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition-colors">
                    <Plus className="w-6 h-6 text-primary" />
                  </div>
                  <p className="font-medium text-foreground">Start a new tree</p>
                  <p className="text-sm text-muted-foreground">Create a family timeline</p>
                </CardContent>
              </Card>
            </DialogTrigger>

            <DialogContent>
              <DialogHeader>
                <DialogTitle className="font-display text-xl">Create a Family Tree</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleCreateFamily} className="space-y-4 mt-4">
                <div className="space-y-2">
                  <Label htmlFor="familyName">Family Name</Label>
                  <Input
                    id="familyName"
                    placeholder="e.g., The Smith Family"
                    value={newFamilyName}
                    onChange={(e) => setNewFamilyName(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={isCreating}>
                  {isCreating ? 'Creating...' : 'Create Tree'}
                </Button>
              </form>
            </DialogContent>
          </Dialog>

          {/* Existing families */}
          {families.map((family) => (
            <Card
              key={family.id}
              className="hover:shadow-md transition-shadow cursor-pointer group"
              onClick={() => navigate(`/tree/${family.id}`)}
            >
              <CardHeader>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors shrink-0">
                    <TreeDeciduous className="w-5 h-5 text-primary" />
                  </div>
                  <div
                    className="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                      title="Edit family"
                      onClick={() => openEditFamily(family)}
                    >
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                      title="Members & invites"
                      onClick={() => openMembersDialog(family)}
                    >
                      <Users className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      title="Delete family"
                      onClick={() => setDeletingFamily(family)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
                <CardTitle className="font-display">{family.name}</CardTitle>
                <CardDescription>
                  Created {new Date(family.createdAt).toLocaleDateString()}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground line-clamp-2">
                  {family.description || 'Click to view and manage this family tree'}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        {families.length === 0 && (
          <div className="text-center mt-12 p-8 rounded-lg bg-muted/50">
            <TreeDeciduous className="w-16 h-16 text-muted-foreground/50 mx-auto mb-4" />
            <h2 className="font-display text-xl mb-2">No family trees yet</h2>
            <p className="text-muted-foreground mb-4">
              Start by creating your first family tree. Add buds for each family member
              and watch your timeline grow.
            </p>
          </div>
        )}
      </main>

      {/* Edit Family Dialog */}
      <Dialog open={!!editingFamily} onOpenChange={(open) => !open && setEditingFamily(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Edit Family Tree</DialogTitle>
            <DialogDescription>
              Update the name or description for this family tree.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveFamily} className="space-y-4 mt-2">
            <div className="space-y-2">
              <Label htmlFor="editFamilyName">Family Name</Label>
              <Input
                id="editFamilyName"
                value={editFamilyName}
                onChange={(e) => setEditFamilyName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="editFamilyDescription">Description</Label>
              <Textarea
                id="editFamilyDescription"
                placeholder="A short note about this family tree..."
                value={editFamilyDescription}
                onChange={(e) => setEditFamilyDescription(e.target.value)}
                rows={3}
                className="resize-none"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditingFamily(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSavingFamily || !editFamilyName.trim()}>
                {isSavingFamily ? 'Saving...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Members & Invites Dialog */}
      <Dialog open={!!membersFamily} onOpenChange={(open) => !open && setMembersFamily(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">
              Members & Invites
            </DialogTitle>
            <DialogDescription>
              Manage who has access to {membersFamily?.name}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 mt-2">
            {/* Current Members */}
            <div className="space-y-3">
              <h3 className="text-sm font-medium text-foreground">Members</h3>
              {isLoadingMembers ? (
                <p className="text-sm text-muted-foreground">Loading members...</p>
              ) : members.length === 0 ? (
                <p className="text-sm text-muted-foreground">No members found.</p>
              ) : (
                <div className="space-y-2">
                  {members.map((member) => (
                    <div
                      key={member.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">
                          {member.userName || member.userEmail || member.userId}
                        </p>
                        {member.userName && member.userEmail && (
                          <p className="text-xs text-muted-foreground truncate">
                            {member.userEmail}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant={member.role === 'owner' ? 'default' : 'secondary'} className="capitalize">
                          {member.role}
                        </Badge>
                        {member.role !== 'owner' && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            title="Remove member"
                            disabled={removingMemberId === member.id}
                            onClick={() => handleRemoveMember(member)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Create Invite */}
            <form onSubmit={handleCreateInvite} className="space-y-3 border-t border-border pt-4">
              <h3 className="text-sm font-medium text-foreground flex items-center gap-2">
                <Mail className="w-4 h-4" />
                Invite a Member
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Input
                  type="email"
                  placeholder="family@example.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="sm:col-span-2"
                  required
                />
                <Select
                  value={inviteRole}
                  onValueChange={(value) => setInviteRole(value as Exclude<FamilyRole, 'owner'>)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Role" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="editor">Editor</SelectItem>
                    <SelectItem value="viewer">Viewer</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" size="sm" disabled={isCreatingInvite || !inviteEmail.trim()}>
                {isCreatingInvite ? 'Creating...' : 'Create Invite'}
              </Button>
            </form>

            {/* Invites List */}
            {invites.length > 0 && (
              <div className="space-y-2 border-t border-border pt-4">
                <h3 className="text-sm font-medium text-foreground">Invites</h3>
                <div className="space-y-2">
                  {invites.map((invite) => {
                    const isAccepted = Boolean(invite.acceptedAt);
                    const isExpired = !isAccepted && new Date(invite.expiresAt).getTime() < Date.now();
                    return (
                      <div
                        key={invite.id}
                        className="rounded-md border border-border px-3 py-2 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium truncate">{invite.email}</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Badge variant="outline" className="capitalize">
                              {invite.role}
                            </Badge>
                            <Badge variant={isAccepted ? 'secondary' : isExpired ? 'destructive' : 'default'}>
                              {isAccepted ? 'Accepted' : isExpired ? 'Expired' : 'Pending'}
                            </Badge>
                          </div>
                        </div>
                        {!isAccepted && !isExpired && (
                          <div className="flex items-center gap-2">
                            <code className="flex-1 text-xs bg-muted px-2 py-1 rounded truncate">
                              {invite.token}
                            </code>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 px-2 shrink-0"
                              onClick={() => handleCopyToken(invite)}
                            >
                              {copiedInviteId === invite.id ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Family Confirmation */}
      <AlertDialog open={!!deletingFamily} onOpenChange={(open) => !open && setDeletingFamily(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &ldquo;{deletingFamily?.name}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. Deleting this family tree will permanently remove
              all of its buds, connections, messages to the future, diary entries, and member
              access.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingFamily}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDeleteFamily();
              }}
              disabled={isDeletingFamily}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeletingFamily ? 'Deleting...' : 'Delete Family'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

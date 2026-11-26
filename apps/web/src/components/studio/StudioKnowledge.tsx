import React, { useEffect, useState } from 'react';
import { Search, Plus, Filter, Edit2, Trash2, Eye, EyeOff, Check, X } from 'lucide-react';
import { api } from '../../api/client';
import type { KnowledgeRecord } from '../../types';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';

export const StudioKnowledge: React.FC = () => {
  const [records, setRecords] = useState<KnowledgeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [visibilityFilter, setVisibilityFilter] = useState('all');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<KnowledgeRecord | null>(null);
  const [formData, setFormData] = useState({
    title: '',
    content: '',
    category: 'identity',
    access_level: 'private' as 'public' | 'private', // Defaults to private!
    tags: '',
    aliases: '',
  });
  const [confirmPublicWarning, setConfirmPublicWarning] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await api.getKnowledge();
      setRecords(data);
    } catch (err) {
      console.error('Failed to load knowledge', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCreateModal = () => {
    setEditingRecord(null);
    setFormData({
      title: '',
      content: '',
      category: 'identity',
      access_level: 'private', // Strict default to private
      tags: '',
      aliases: '',
    });
    setConfirmPublicWarning(false);
    setIsModalOpen(true);
  };

  const openEditModal = (rec: KnowledgeRecord) => {
    setEditingRecord(rec);
    setFormData({
      title: rec.title,
      content: rec.content,
      category: rec.category,
      access_level: rec.access_level === 'public' ? 'public' : 'private',
      tags: rec.tags?.join(', ') || '',
      aliases: rec.aliases?.join(', ') || '',
    });
    setConfirmPublicWarning(false);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim() || !formData.content.trim()) return;

    if (formData.access_level === 'public' && (!editingRecord || editingRecord.access_level !== 'public')) {
      if (!confirmPublicWarning) {
        setConfirmPublicWarning(true);
        return;
      }
    }

    try {
      const payload: any = {
        title: formData.title.trim(),
        content: formData.content.trim(),
        category: formData.category,
        access_level: formData.access_level,
        tags: formData.tags.split(',').map((t) => t.trim()).filter(Boolean),
        aliases: formData.aliases.split(',').map((a) => a.trim()).filter(Boolean),
      };

      if (editingRecord) {
        await api.updateKnowledge(editingRecord.id, payload);
      } else {
        await api.createKnowledge(payload);
      }

      setIsModalOpen(false);
      await loadData();
    } catch (err: any) {
      alert(`Save failed: ${err.message}`);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Archive this knowledge record? It will no longer be retrieved for prompts.')) {
      await api.deleteKnowledge(id);
      await loadData();
    }
  };

  // Filter list
  const filtered = records.filter((r) => {
    const matchesSearch =
      r.title.toLowerCase().includes(search.toLowerCase()) ||
      r.content.toLowerCase().includes(search.toLowerCase());
    const matchesCat = categoryFilter === 'all' || r.category === categoryFilter;
    const matchesVis = visibilityFilter === 'all' || r.access_level === visibilityFilter;
    return matchesSearch && matchesCat && matchesVis;
  });

  const categories = Array.from(new Set(records.map((r) => r.category)));

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Knowledge Base Records
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Manage granular factual chunks ingested into Cloudflare D1 with scope authorization.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={openCreateModal}>
          <Plus size={15} /> Add Record
        </Button>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-glass)]">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            placeholder="Search title, content, or tags..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="text-xs bg-[var(--bg-surface-hover)] text-[var(--text-primary)] border border-[var(--border-glass)] rounded-lg px-2.5 py-1.5 focus:outline-none"
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={visibilityFilter}
          onChange={(e) => setVisibilityFilter(e.target.value)}
          className="text-xs bg-[var(--bg-surface-hover)] text-[var(--text-primary)] border border-[var(--border-glass)] rounded-lg px-2.5 py-1.5 focus:outline-none"
        >
          <option value="all">All Scopes</option>
          <option value="public">Public</option>
          <option value="private">Private</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {/* Records Table */}
      <div className="border border-[var(--border-glass)] rounded-2xl overflow-hidden bg-[var(--bg-surface)] shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-glass)] bg-[var(--bg-glass)] text-[var(--text-muted)] uppercase tracking-wider font-mono text-[11px]">
              <tr>
                <th className="px-4 py-3">Title & Category</th>
                <th className="px-4 py-3">Scope</th>
                <th className="px-4 py-3">Version</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-glass)]">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-[var(--bg-surface-hover)] transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-medium text-[var(--text-primary)] line-clamp-1">{r.title}</div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{r.category}</div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={r.access_level === 'public' ? 'success' : r.access_level === 'private' ? 'warning' : 'outline'}>
                      {r.access_level === 'public' ? <Eye size={10} className="mr-1 inline" /> : <EyeOff size={10} className="mr-1 inline" />}
                      {r.access_level}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 font-mono text-[var(--text-muted)]">v{r.version}</td>
                  <td className="px-4 py-3 text-[var(--text-muted)] font-mono text-[11px]">
                    {r.updated_at?.slice(0, 10)}
                  </td>
                  <td className="px-4 py-3 text-right space-x-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(r)}
                      className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                      title="Edit"
                    >
                      <Edit2 size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(r.id)}
                      className="p-1 rounded text-[var(--text-muted)] hover:text-red-400 hover:bg-[var(--bg-surface)]"
                      title="Archive"
                    >
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[var(--text-muted)]">
                    {loading ? 'Loading knowledge records...' : 'No records match active filters.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Record Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingRecord ? 'Edit Knowledge Record' : 'Add New Knowledge Record'}
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Record Title"
            required
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            placeholder="e.g. Master of Technology Degree Overview"
          />

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">Factual Content</label>
            <textarea
              required
              rows={4}
              value={formData.content}
              onChange={(e) => setFormData({ ...formData, content: e.target.value })}
              placeholder="Enter verified Markdown factual content..."
              className="w-full px-3 py-2 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-glass)] rounded-xl focus:outline-none focus:border-[var(--border-glass-hover)] transition-all font-mono text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">Category</label>
              <input
                type="text"
                required
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-glass)] rounded-xl focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">Access Level</label>
              <select
                value={formData.access_level}
                onChange={(e) => {
                  setFormData({ ...formData, access_level: e.target.value as any });
                  setConfirmPublicWarning(false);
                }}
                className="w-full px-3 py-2 text-xs bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-glass)] rounded-xl focus:outline-none"
              >
                <option value="private">Private (Default / Owner only)</option>
                <option value="public">Public (Visible to all visitors)</option>
              </select>
            </div>
          </div>

          <Input
            label="Tags (comma-separated)"
            value={formData.tags}
            onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
            placeholder="education, iit patna, mtech"
          />

          <Input
            label="Multilingual Aliases (comma-separated)"
            value={formData.aliases}
            onChange={(e) => setFormData({ ...formData, aliases: e.target.value })}
            placeholder="college, degree, padhai"
          />

          {confirmPublicWarning && (
            <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-800/50 text-xs text-amber-200 space-y-1">
              <p className="font-semibold">Confirm Public Visibility:</p>
              <p>
                Marking this record as <strong>Public</strong> makes it retrievable by anonymous website visitors and public chat prompts. Confirm you wish to publish this record.
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {confirmPublicWarning ? 'Confirm & Publish Publicly' : editingRecord ? 'Save Changes' : 'Create Record'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

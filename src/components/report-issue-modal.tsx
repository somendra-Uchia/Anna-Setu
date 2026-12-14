"use client";

import { useState } from "react";
import { Button, Input, Modal, Select, Textarea } from "./ui";
import { useApp } from "./providers";

export function ReportIssueModal({
  open,
  onClose,
  entityType,
  entityId,
  entityLabel,
}: {
  open: boolean;
  onClose: () => void;
  entityType: "batch" | "allocation" | "task" | "organisation";
  entityId: string;
  entityLabel: string;
}) {
  const { toast } = useApp();
  const [saving, setSaving] = useState(false);
  const [category, setCategory] = useState("food_safety");
  const [severity, setSeverity] = useState("medium");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/disputes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entityType, entityId, category, severity, subject, description }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit report");
      toast(`Incident ${data.dispute.disputeCode} submitted to inspectors.`, "success");
      setSubject("");
      setDescription("");
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Report Issue — ${entityLabel}`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="food_safety">Food Safety Concern</option>
            <option value="quantity_mismatch">Quantity Mismatch</option>
            <option value="late_pickup">Late Pickup / Access</option>
            <option value="packaging_damage">Packaging Damage</option>
            <option value="conduct">Conduct / Communication</option>
            <option value="other">Other</option>
          </Select>
          <Select label="Severity" value={severity} onChange={(e) => setSeverity(e.target.value)}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical (Safety)</option>
          </Select>
        </div>
        <Input
          label="Subject"
          required
          placeholder="Brief summary of the issue"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        />
        <Textarea
          label="Details"
          required
          rows={4}
          placeholder="Describe what happened, including time and observations..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" loading={saving}>
            Submit Report
          </Button>
        </div>
      </form>
    </Modal>
  );
}

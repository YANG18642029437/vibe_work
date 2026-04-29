import type { FormEvent } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { projectTypes } from "@/lib/workbench/constants";
import type { ProjectType } from "@/types/workbench";

interface ProjectCreatePanelProps {
  projectName: string;
  projectType: ProjectType;
  prompt: string;
  canCreate: boolean;
  onProjectNameChange: (value: string) => void;
  onProjectTypeChange: (value: ProjectType) => void;
  onPromptChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export const ProjectCreatePanel = ({
  projectName,
  projectType,
  prompt,
  canCreate,
  onProjectNameChange,
  onProjectTypeChange,
  onPromptChange,
  onSubmit
}: ProjectCreatePanelProps) => (
  <Card>
    <CardHeader>
      <CardTitle className="flex items-center gap-2 text-base">
        <Plus className="size-4" />
        新建项目
      </CardTitle>
    </CardHeader>
    <CardContent>
      <form className="flex flex-col gap-4" onSubmit={onSubmit}>
        <label className="flex flex-col gap-2 text-sm">
          <span>项目名称</span>
          <Input value={projectName} onChange={(event) => onProjectNameChange(event.target.value)} />
        </label>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm">应用类型</legend>
          <div className="grid grid-cols-2 gap-2">
            {projectTypes.map((type) => (
              <Button
                key={type.value}
                type="button"
                size="sm"
                variant={projectType === type.value ? "default" : "outline"}
                onClick={() => onProjectTypeChange(type.value)}
              >
                {type.label}
              </Button>
            ))}
          </div>
        </fieldset>
        <label className="flex flex-col gap-2 text-sm">
          <span>自然语言需求</span>
          <Textarea value={prompt} rows={8} onChange={(event) => onPromptChange(event.target.value)} />
        </label>
        <Button type="submit" disabled={!canCreate}>
          <Plus data-icon="inline-start" />
          创建项目
        </Button>
      </form>
    </CardContent>
  </Card>
);

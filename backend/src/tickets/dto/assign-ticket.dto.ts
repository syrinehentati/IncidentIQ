import { IsOptional, IsUUID, ValidateIf } from 'class-validator';

/** Omit a field to leave it unchanged; send null to clear it. */
export class AssignTicketDto {
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  assigned_group_id?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  assignee_id?: string | null;
}

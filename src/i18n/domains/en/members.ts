// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { membersViews as frenchViews } from "../members"
import certificate from "../../../../messages/en/members/certificate.json"
import memberAbsences from "../../../../messages/en/members/member-absences.json"
import memberActivity from "../../../../messages/en/members/member-activity.json"
import memberAnswers from "../../../../messages/en/members/member-answers.json"
import memberConfirmations from "../../../../messages/en/members/member-confirmations.json"
import memberDuplicates from "../../../../messages/en/members/member-duplicates.json"
import memberFacts from "../../../../messages/en/members/member-facts.json"
import memberForm from "../../../../messages/en/members/member-form.json"
import memberImport from "../../../../messages/en/members/member-import.json"
import memberMerge from "../../../../messages/en/members/member-merge.json"
import memberRecord from "../../../../messages/en/members/member-record.json"
import membersExport from "../../../../messages/en/members/members-export.json"
import members from "../../../../messages/en/members/members.json"
import membersReport from "../../../../messages/en/members/members-report.json"

/** The views of messages/en/members/, one file each. */
export const membersViews: typeof frenchViews = {
  certificate,
  memberAbsences,
  memberActivity,
  memberAnswers,
  memberConfirmations,
  memberDuplicates,
  memberFacts,
  memberForm,
  memberImport,
  memberMerge,
  memberRecord,
  membersExport,
  members,
  membersReport,
}

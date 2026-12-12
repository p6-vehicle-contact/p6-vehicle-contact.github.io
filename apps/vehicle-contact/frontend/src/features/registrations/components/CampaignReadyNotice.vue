<script setup>
// "The campaign is ready" notice of step 1. The public path also names the campaign and says until when it takes requests.
defineProps({ campaign: { type: Object, default: null }, isPublic: Boolean })
const day = (iso) => new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' })
</script>

<template>
  <div class="alert alert-success mt-3" data-campaign-ready>
    <span>{{ isPublic && campaign?.campaignName ? `แคมเปญ "${campaign.campaignName}" พร้อมรับคำขอ` : 'แคมเปญพร้อมรับคำขอ' }}<template v-if="isPublic && campaign?.endsAt"> · รับถึง {{ day(campaign.endsAt) }}</template></span>
  </div>
</template>

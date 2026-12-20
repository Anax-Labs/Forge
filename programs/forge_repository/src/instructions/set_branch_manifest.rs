//! `set_branch_manifest` — record where a branch's contents are stored (ADR 0010).
//!
//! The digest is a location hint, never evidence: readers re-hash the manifest
//! and every object it leads to. It is stored in bytes that were reserved, so
//! accounts created before this instruction read as "no manifest".

use anchor_lang::prelude::*;

use crate::errors::ForgeError;
use crate::events::BranchManifestSet;
use crate::refs::{require_branch_binding, require_min_role};
use crate::state::permission::ROLE_MAINTAINER;
use crate::state::{BranchAccount, RepositoryAccount};

/// Accounts for [`crate::forge_repository::set_branch_manifest`].
#[event_cpi]
#[derive(Accounts)]
pub struct SetBranchManifest<'info> {
    /// Repository owner, or a maintainer (permission PDA as remaining account).
    pub authority: Signer<'info>,

    /// Repository the branch belongs to.
    pub repository: Account<'info, RepositoryAccount>,

    /// The branch to annotate; must be the canonical `["branch", repo, name]` PDA.
    #[account(mut)]
    pub branch: Account<'info, BranchAccount>,
}

/// Handler for `set_branch_manifest`.
///
/// An all-zero `manifest` clears the pointer.
///
/// # Errors
/// - [`ForgeError::Unauthorized`] / [`ForgeError::InsufficientRole`] if the
///   authority may not update the branch.
/// - [`ForgeError::InvalidPda`] for a branch of another repository.
/// - [`ForgeError::StaleBranchHead`] if `expected_head_seq` is out of date.
pub fn handler(
    ctx: Context<SetBranchManifest>,
    manifest: [u8; 32],
    expected_head_seq: u64,
) -> Result<()> {
    let authority_key = ctx.accounts.authority.key();
    let repo_key = ctx.accounts.repository.key();
    require_min_role(
        &repo_key,
        &ctx.accounts.repository.owner,
        &authority_key,
        ROLE_MAINTAINER,
        ctx.remaining_accounts.first(),
    )?;

    let branch_key = ctx.accounts.branch.key();
    let branch = &mut ctx.accounts.branch;
    require_keys_eq!(branch.repo, repo_key, ForgeError::InvalidPda);
    require_branch_binding(&repo_key, &branch.name, &branch_key)?;
    require_eq!(
        branch.head_seq,
        expected_head_seq,
        ForgeError::StaleBranchHead
    );
    branch.manifest = manifest;

    let name = branch.name;
    emit_cpi!(BranchManifestSet {
        repository: repo_key,
        name,
        manifest,
        head_seq: expected_head_seq,
        actor: authority_key,
        slot: Clock::get()?.slot,
    });

    Ok(())
}

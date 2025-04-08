import React, { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { createPortal } from "react-dom";
import { supabase } from "@/integrations/supabase/client";

interface DeleteMissionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  missionName?: string;
  missionId?: string;
}

export function DeleteMissionDialog({
  isOpen,
  onClose,
  onConfirm,
  missionName,
  missionId,
}: DeleteMissionDialogProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  
  useEffect(() => {
    // Handle escape key
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    // Handle clicking outside
    const handleOutsideClick = (e: MouseEvent) => {
      if (modalRef.current && !modalRef.current.contains(e.target as Node) && isOpen) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
      document.addEventListener('mousedown', handleOutsideClick);
      // Prevent body scrolling when modal is open
      document.body.style.overflow = 'hidden';
    }

    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.removeEventListener('mousedown', handleOutsideClick);
      // Restore body scrolling
      document.body.style.overflow = '';
      // Make absolutely sure pointer-events are restored
      document.body.style.pointerEvents = '';
    };
  }, [isOpen, onClose]);

  const handleDeleteMission = async () => {
    if (!missionId) {
      console.error('No missionId provided to DeleteMissionDialog');
      return;
    }
    
    console.log('Starting mission deletion process for mission ID:', missionId);
    
    try {
      // Call the Supabase RPC function to delete the mission and all related records
      const { data, error } = await supabase.rpc('delete_mission_cascade', {
        p_mission_id: missionId
      });
      
      console.log('RPC function response:', { data, error });
      
      if (error) {
        console.error('Error deleting mission:', error);
        throw error;
      }
      
      console.log('Mission successfully deleted');
      
      // Call the original onConfirm callback to handle UI updates
      onConfirm();
      
      // Close the dialog after successful deletion
      onClose();
    } catch (error) {
      console.error('Error deleting mission:', error);
      alert('Une erreur est survenue lors de la suppression de la mission. Veuillez réessayer.');
    }
  };

  if (!isOpen) return null;

  // Use createPortal to append the modal directly to the body
  // This prevents it from interfering with other DOM elements' hover events
  return createPortal(
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      style={{ pointerEvents: 'auto' }}
    >
      <div 
        ref={modalRef}
        className="bg-white rounded-md shadow-lg p-6 w-full max-w-md"
        style={{ pointerEvents: 'auto' }}
      >
        <div className="mb-4">
          <h2 className="text-lg font-semibold">Confirmer la suppression</h2>
          <p className="text-sm text-gray-500">
            Êtes-vous sûr de vouloir supprimer la mission {missionName || ""} ?
            <br />
            Cette action est irréversible.
          </p>
        </div>
        <div className="flex justify-end space-x-2">
          <Button 
            variant="outline" 
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
          >
            Annuler
          </Button>
          <Button 
            variant="destructive" 
            onClick={(e) => {
              e.stopPropagation();
              handleDeleteMission();
            }}
          >
            Supprimer
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
} 